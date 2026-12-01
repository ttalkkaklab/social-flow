import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const rate = 2000;
const windowSize = 1280; // 640 ms. Ignore single syllables and silence.
function decode(file) {
    const bytes = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', 'file:' + file, '-map', '0:a:0', '-ac', '1',
        '-af', 'highpass=f=80,lowpass=f=650', '-ar', String(rate), '-f', 'f32le', '-'], { timeout: 20000, maxBuffer: 4 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
    return new Float32Array(Uint8Array.from(bytes).buffer);
}
/** Compare the signed performance at its planned time, including the quiet intervals between turns. */
export function compareSuppliedTrack(file, source, startSeconds = 0, maxSeconds) {
    const samples = decode(source);
    const start = Math.round(startSeconds * rate);
    const reference = samples.subarray(start, maxSeconds === undefined ? undefined : start + Math.round(maxSeconds * rate));
    const take = decode(file);
    const durationDifferenceSeconds = (take.length - reference.length) / rate;
    if (reference.length < windowSize || take.length < windowSize)
        return { status: 'unmeasured', durationDifferenceSeconds };
    // Search only within one video frame for codec delay. A longer shift should reach review.
    let bestLag = 0, best = -1;
    for (let lag = -80; lag <= 80; lag++) {
        let cross = 0, refEnergy = 0, takeEnergy = 0;
        for (let i = 80; i < Math.min(reference.length, take.length) - 80; i += 13) {
            const x = reference[i], y = take[i + lag];
            cross += x * y;
            refEnergy += x * x;
            takeEnergy += y * y;
        }
        const similarity = Math.abs(cross) / Math.sqrt(Math.max(1e-20, refEnergy * takeEnergy));
        if (similarity > best || similarity === best && Math.abs(lag) < Math.abs(bestLag)) {
            best = similarity;
            bestLag = lag;
        }
    }
    let activeWindows = 0, changedWindows = 0;
    const length = Math.max(reference.length, take.length - bestLag);
    for (let from = 0; from < length; from += rate / 4) {
        let cross = 0, refEnergy = 0, takeEnergy = 0;
        const end = Math.min(from + rate / 4, length);
        for (let i = from; i < end; i++) {
            const x = reference[i] ?? 0, y = take[i + bestLag] ?? 0;
            cross += x * y;
            refEnergy += x * x;
            takeEnergy += y * y;
        }
        const floor = (end - from) * 1e-8;
        if (refEnergy > floor)
            activeWindows++;
        if (Math.max(refEnergy, takeEnergy) > floor &&
            (Math.min(refEnergy, takeEnergy) <= floor || Math.abs(cross) < 0.7 * Math.sqrt(refEnergy * takeEnergy)))
            changedWindows++;
    }
    const status = activeWindows === 0 ? 'unmeasured' : changedWindows || Math.abs(durationDifferenceSeconds) > 0.1
        ? 'supplied_track_differs' : 'supplied_waveform_consistent';
    return { status, activeWindows, changedWindows, offsetSeconds: bestLag / rate, durationDifferenceSeconds };
}
function locate(take, ref, threshold) {
    if (ref.length > take.length || ref.length < windowSize)
        return;
    let energy = 0;
    for (const sample of ref)
        energy += sample * sample;
    if (energy / ref.length < 1e-8)
        return;
    function similarity(offset, stride, start = 0, end = ref.length) {
        let dot = 0, a = 0, b = 0;
        for (let i = start; i < end; i += stride) {
            const x = ref[i], y = take[offset + i];
            dot += x * y;
            a += x * x;
            b += y * y;
        }
        return b > 1e-12 ? Math.abs(dot) / Math.sqrt(Math.max(1e-20, a * b)) : 0;
    }
    // A sustained tone is ambiguous across recordings. Require non-periodic content.
    for (let lag = 3; lag <= 45; lag++) {
        let dot = 0, a = 0, b = 0;
        for (let i = lag; i < ref.length; i += 5) {
            const x = ref[i], y = ref[i - lag];
            dot += x * y;
            a += x * x;
            b += y * y;
        }
        if (Math.abs(dot) > 0.985 * Math.sqrt(a * b))
            return;
    }
    const stride = Math.max(1, Math.floor(ref.length / 96));
    let best = threshold, position = -1;
    for (let offset = 0; offset <= take.length - ref.length; offset++) {
        if (similarity(offset, stride) < 0.47)
            continue;
        const score = similarity(offset, 1);
        if (score <= best)
            continue;
        // A near-silent tail can otherwise turn a copied prefix into a full match.
        let active = 0, aligned = 0;
        for (let part = 0; part < 4; part++) {
            const start = Math.floor(part * ref.length / 4), end = Math.floor((part + 1) * ref.length / 4);
            let power = 0;
            for (let i = start; i < end; i++)
                power += ref[i] * ref[i];
            if (power < energy * 0.002)
                continue;
            active++;
            if (similarity(offset, 1, start, end) > 0.48)
                aligned++;
        }
        if (active >= 2 && aligned === active) {
            best = score;
            position = offset;
        }
    }
    if (position >= 0)
        return { startSeconds: position / rate, waveformCorrelation: Number(best.toFixed(3)) };
}
export function checkVoiceReplay(file, references) {
    if (!references.length)
        return { status: 'no_voice_references' };
    const matches = [];
    const unresolved = [];
    try {
        const take = decode(file);
        for (const r of references) {
            try {
                if (createHash('sha256').update(readFileSync(r.path)).digest('hex') !== r.sha256) {
                    unresolved.push(r.speaker);
                    continue;
                }
                const ref = decode(r.path);
                if (Math.min(ref.length, take.length) < windowSize) {
                    unresolved.push(r.speaker);
                    continue;
                }
                const whole = locate(take, ref, 0.67);
                if (whole) {
                    matches.push({ speaker: r.speaker, audioIndex: r.audioIndex, kind: 'full', referenceStartSeconds: 0, durationSeconds: ref.length / rate, ...whole });
                    continue;
                }
                let strongest;
                for (let start = 0; start <= ref.length - windowSize; start += 320) {
                    const partial = locate(take, ref.subarray(start, start + windowSize), 0.70);
                    if (partial && (!strongest || partial.waveformCorrelation > strongest.waveformCorrelation))
                        strongest = { ...partial, referenceStartSeconds: start / rate };
                }
                if (strongest)
                    matches.push({ speaker: r.speaker, audioIndex: r.audioIndex, kind: 'partial', durationSeconds: windowSize / rate, ...strongest });
            }
            catch {
                unresolved.push(r.speaker);
            }
        }
        return { status: matches.length ? 'possible_reference_replay' : unresolved.length ? 'unmeasured' : 'no_full_sample_match', matches, unresolved };
    }
    catch {
        return { status: 'unmeasured' };
    }
}
