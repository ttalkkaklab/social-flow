import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { z } from 'zod';
const exec = promisify(execFile);
const epsilon = 1e-9;
const fraction = z.number().finite().min(0).max(1);
const region = z.object({ x: fraction, y: fraction, width: fraction.min(.04), height: fraction.min(.04) }).strict()
    .refine(r => r.x + r.width <= 1 + epsilon && r.y + r.height <= 1 + epsilon, 'Keep the entire box inside the picture.');
const overlap = (a, b) => a.x + epsilon < b.x + b.width && b.x + epsilon < a.x + a.width &&
    a.y + epsilon < b.y + b.height && b.y + epsilon < a.y + a.height;
export const motionCheck = z.object({
    label: z.string().trim().min(1).max(120), start: z.number().finite().min(0), end: z.number().finite().positive(),
    foreground: region, background: region, landmark: region,
}).strict().refine(r => r.end - r.start >= .75 - epsilon && r.end - r.start <= 12 + epsilon, 'Use a single shot lasting 0.75 to 12 seconds.')
    .refine(r => !overlap(r.foreground, r.background) && !overlap(r.landmark, r.foreground) && !overlap(r.landmark, r.background), 'Use separate boxes for the moving subject, background people and fixed landmark.');
// Normalized coordinates in the displayed frame. Compare patches with the same spatial
// sampling in portrait and landscape. No physical distances are inferred from this grid.
const size = 384, fps = 8, radius = 6;
const quantile = (values, p) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * p)];
const rounded = (n) => Math.round(n * 1000) / 1000;
// Normalized correlation rejects global luminance changes. The landmark is the only
// patch allowed to choose an offset. Letting the crowd choose it would hide their motion.
function patch(first, box) {
    const x0 = Math.max(radius, Math.ceil(size * box.x)), x1 = Math.min(size - radius - 1, Math.floor(size * (box.x + box.width)));
    const y0 = Math.max(radius, Math.ceil(size * box.y)), y1 = Math.min(size - radius - 1, Math.floor(size * (box.y + box.height)));
    const at = [];
    for (let y = y0; y < y1; y += Math.ceil((y1 - y0) / 24))
        for (let x = x0; x < x1; x += Math.ceil((x1 - x0) / 24))
            at.push(y * size + x);
    const n = at.length, mean = at.reduce((sum, i) => sum + first[i], 0) / n;
    const values = at.map(i => first[i] - mean), energy = values.reduce((sum, v) => sum + v * v, 0);
    return {
        textured: n >= 100 && energy / n >= 36,
        change(frame, dx, dy) {
            const offset = Math.floor(dy) * size + Math.floor(dx), u = dx - Math.floor(dx), v = dy - Math.floor(dy);
            let sum = 0, squares = 0, cross = 0;
            for (let k = 0; k < n; k++) {
                const i = at[k] + offset;
                const p = (1 - v) * ((1 - u) * frame[i] + u * frame[i + 1]) + v * ((1 - u) * frame[i + size] + u * frame[i + size + 1]);
                sum += p;
                squares += p * p;
                cross += values[k] * p;
            }
            const variance = squares - sum * sum / n;
            return variance < 1 ? 1 : Math.max(0, 1 - cross / Math.sqrt(variance * energy));
        },
    };
}
export async function inspectBackgroundMotion(file, check) {
    const seconds = check.end - check.start;
    // Keep the first actual frame in each time bin. The fps filter would clone frames from a sparse source.
    const select = `select='isnan(prev_selected_t)+gt(floor(t*${fps}),floor(prev_selected_t*${fps}))'`;
    const { stdout } = await exec('ffmpeg', ['-v', 'error', '-nostdin', '-ss', String(check.start), '-i', file, '-t', String(seconds),
        '-map', '0:v:0', '-vf', `${select},scale=${size}:${size}:flags=area,format=gray`, '-an', '-fps_mode', 'passthrough', '-f', 'rawvideo', 'pipe:1'], { encoding: 'buffer', maxBuffer: 16 * 1024 * 1024, timeout: 30000 });
    const stride = size * size, samples = Math.floor(stdout.length / stride);
    const evidence = { ...check, samples, maxFps: fps, measure: '1 minus patch correlation to first sample, after landmark translation' };
    const inconclusive = (reason) => ({ ...evidence, signal: 'inconclusive', reason });
    if (samples < 6 || samples < Math.floor(seconds * fps) - 1)
        return inconclusive('Too few decoded samples.');
    const first = stdout.subarray(0, stride);
    const [fixed, subject, people] = [check.landmark, check.foreground, check.background].map(box => patch(first, box));
    if (![fixed, subject, people].every(p => p.textured))
        return inconclusive('Use larger or more textured regions.');
    // A straight edge or a repeating tile can correlate perfectly at several offsets.
    // Check the landmark against itself before using it to explain motion elsewhere.
    for (let y = -radius; y <= radius; y++)
        for (let x = -radius; x <= radius; x++) {
            if ((x || y) && fixed.change(first, x, y) < .0001)
                return inconclusive('Ambiguous landmark. Pick a distinctive corner with texture in both directions.');
        }
    const landmark = [], foreground = [], background = [];
    for (let i = 1; i < samples; i++) {
        const frame = stdout.subarray(i * stride, (i + 1) * stride);
        let dx = 0, dy = 0, error = fixed.change(frame, 0, 0);
        function search(range, step) {
            const x0 = dx, y0 = dy;
            for (let y = y0 - range; y <= y0 + range; y += step)
                for (let x = x0 - range; x <= x0 + range; x += step) {
                    const diff = fixed.change(frame, x, y);
                    if (diff < error) {
                        error = diff;
                        dx = x;
                        dy = y;
                    }
                }
        }
        search(radius, 1);
        if (Math.abs(dx) === radius || Math.abs(dy) === radius)
            return inconclusive('Landmark drift exceeds the search window.');
        search(.75, .25);
        if (error > .10)
            return inconclusive('Unstable landmark. Check for a cut, camera change or occlusion.');
        landmark.push(error);
        foreground.push(subject.change(frame, dx, dy));
        background.push(people.change(frame, dx, dy));
    }
    const changes = { landmark: rounded(quantile(landmark, .9)), foreground: rounded(quantile(foreground, .75)),
        background: rounded(quantile(background, .9)), backgroundPeak: rounded(Math.max(...background)) };
    // This is a triage signal for mostly fixed setups. A changed patch may be a passing
    // sleeve, focus change or moving light. It never certifies independent acting.
    if (changes.foreground < .10 || changes.landmark > .05)
        return { ...inconclusive('No clear moving foreground against a stable landmark.'), changes };
    // A narrow band around the nominal 0.04 cutoff avoids reversing a decision over a few
    // thousandths of correlation due to sampling or compression.
    if (changes.background >= .03 && changes.background <= .05)
        return { ...inconclusive('Borderline background change (0.03 to 0.05). Replay the interval and inspect a second region.'), changes };
    if (changes.background < .03 && changes.backgroundPeak >= .08)
        return { ...inconclusive('Brief change only. Inspect for a passing obstruction or a short gesture.'), changes };
    const signal = changes.background < .03 ? 'possible_freeze' : 'change_observed';
    return { ...evidence, changes, signal };
}
