/** Local FastH3 scenes: keep the native render, deliver the storyboard length and record both files. */
import * as fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { checkFasth3VoiceReplay } from './fasth3-omni.js';
import { mediaHash, resolveOutputFile } from './media-utils.js';
import { atomicJson } from './routing-files.js';
import { VIDEO_ADAPTERS } from './video-registry.js';
export function fasth3Files(plan) {
    const target = resolveOutputFile(String(plan.args.outputPath), String(plan.args.filename), 'video');
    const folder = path.join(plan.episode, '.work/fasth3', plan.id);
    return { target, folder, raw: path.join(folder, 'native.mp4'), receipt: path.join(folder, 'delivery.json') };
}
function verifyDelivery(plan) {
    const { target, raw, receipt } = fasth3Files(plan);
    const saved = JSON.parse(fs.readFileSync(receipt, 'utf8'));
    if (saved.planId !== plan.id || saved.requestId !== plan.requestId ||
        saved.sha256 !== mediaHash(target) || saved.nativeSha256 !== mediaHash(raw))
        throw new Error('FastH3 output differs from the approved receipt');
    return saved;
}
async function deliver(plan, dispatch) {
    const { target, folder, raw } = fasth3Files(plan);
    if (fs.existsSync(raw) || fs.existsSync(target))
        throw new Error('FastH3 output already exists; inspect the existing request');
    // Always keep native.mp4 untrimmed and unmuted; finalize() applies overlap/tail trims and optional muting on target.
    const nativeArgs = {
        ...plan.args,
        ...(plan.args.generateAudio === false ? { generateAudio: true } : {}),
        ...(plan.tool === 'fasth3_extend' ? { trimOverlap: false } : {}),
        outputPath: folder,
        filename: 'native.mp4',
    };
    const result = await dispatch(plan.tool, nativeArgs);
    if (result.isError)
        return result;
    const delivered = finalize(plan);
    return { content: [{ type: 'text', text: JSON.stringify(delivered) }] };
}
function resolveCanvas(plan, raw) {
    if (typeof plan.args.width === 'number' && typeof plan.args.height === 'number') {
        return { width: plan.args.width, height: plan.args.height };
    }
    const sourceFile = typeof plan.args.sourceVideoPath === 'string' && fs.existsSync(plan.args.sourceVideoPath)
        ? plan.args.sourceVideoPath : raw;
    const report = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', sourceFile], { encoding: 'utf8' }));
    const v = report.streams?.[0];
    return { width: Number(v?.width), height: Number(v?.height) };
}
function finalize(plan) {
    const { target, raw, receipt } = fasth3Files(plan);
    if (fs.existsSync(receipt))
        return verifyDelivery(plan);
    const scene = plan.sceneRequest;
    const duration = scene.frameCount / scene.fps;
    const wantAudio = plan.args.generateAudio !== false;
    const skip = plan.mlxDeployment?.overlapFrames ?? 0;
    const expectedCanvas = resolveCanvas(plan, raw);
    const inspect = (file, frames, expectAudio) => {
        const report = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries',
            'stream=codec_type,width,height,nb_frames,avg_frame_rate,duration', '-of', 'json', file], { encoding: 'utf8' }));
        const video = report.streams.find((stream) => stream.codec_type === 'video');
        const audio = report.streams.find((stream) => stream.codec_type === 'audio');
        if (Number(video?.nb_frames) !== frames || video?.avg_frame_rate !== '24/1' ||
            video.width !== expectedCanvas.width || video.height !== expectedCanvas.height ||
            (expectAudio
                ? (!audio || !Number.isFinite(Number(audio.duration)) || Number(audio.duration) < frames / scene.fps - 0.05)
                : Boolean(audio)))
            throw new Error('FastH3 output differs from the approved picture or audio timing');
    };
    inspect(raw, Number(plan.args.numFrames), true);
    const scratch = fs.mkdtempSync(path.join(path.dirname(target), '.fasth3-delivery-'));
    const temporary = path.join(scratch, 'delivery.mp4');
    try {
        if (skip > 0 || scene.frameCount !== plan.args.numFrames || !wantAudio) {
            const endFrame = skip + scene.frameCount;
            const filterParts = [`[0:v:0]trim=start_frame=${skip}:end_frame=${endFrame},setpts=PTS-STARTPTS[v]`];
            const mapArgs = ['-map', '[v]'];
            if (wantAudio) {
                filterParts.push(`[0:a:0]atrim=start=${skip / scene.fps}:end=${endFrame / scene.fps},asetpts=PTS-STARTPTS[a]`);
                mapArgs.push('-map', '[a]', '-c:a', 'aac', '-b:a', '192k');
            }
            else {
                mapArgs.push('-an');
            }
            execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-n', '-i', raw,
                '-filter_complex', filterParts.join(';'),
                ...mapArgs,
                '-c:v', 'libx264', '-crf', '16', '-preset', 'fast',
                '-movflags', '+faststart', temporary], { timeout: 120_000 });
            inspect(temporary, scene.frameCount, wantAudio);
        }
        else
            fs.copyFileSync(raw, temporary, fs.constants.COPYFILE_EXCL);
        try {
            fs.linkSync(temporary, target);
        }
        catch (error) {
            if (error.code !== 'EEXIST' || mediaHash(target) !== mediaHash(temporary))
                throw error;
        }
    }
    finally {
        fs.rmSync(scratch, { recursive: true, force: true });
    }
    const promptSha256 = typeof plan.args.prompt === 'string'
        ? createHash('sha256').update(plan.args.prompt).digest('hex') : undefined;
    const operation = VIDEO_ADAPTERS[plan.tool]?.operation ?? 'reference';
    const delivered = {
        success: true, path: target, nativePath: raw, model: plan.args.model, operation,
        planId: plan.id, requestId: plan.requestId, frames: scene.frameCount, nativeFrames: plan.args.numFrames,
        ...(skip > 0 ? { overlapFrames: skip } : {}),
        ...(typeof plan.args.steps === 'number' ? { steps: plan.args.steps } : {}),
        ...(plan.args.turbo === true ? { turbo: true } : {}),
        ...(promptSha256 ? { promptSha256 } : {}),
        fps: scene.fps, width: expectedCanvas.width, height: expectedCanvas.height, hasAudio: wantAudio, durationSeconds: duration,
        ...(wantAudio ? {
            voiceReferenceCheck: checkFasth3VoiceReplay(target, (plan.voiceContinuity?.speakers ?? []).flatMap(s => s.reference && s.audioIndex ? [{ ...s.reference, audioIndex: s.audioIndex, speaker: s.speaker }] : [])),
        } : {}),
        deployment: plan.mlxDeployment, inputs: plan.inputs, sha256: mediaHash(target), nativeSha256: mediaHash(raw),
    };
    atomicJson(receipt, delivered);
    return delivered;
}
export const fasth3Lifecycle = {
    // A plan without a deployment record keeps the ordinary dispatch.
    owns: plan => Boolean(plan.mlxDeployment),
    submit: deliver,
    verify: async (plan) => { verifyDelivery(plan); },
    async observe(plan, job) {
        // A completed delivery is judged by its own receipt; it is never rebuilt from whatever file is there now.
        if (job.status === 'completed' || !fs.existsSync(fasth3Files(plan).raw))
            return { state: 'unchanged' };
        return { state: 'completed', result: { content: [{ type: 'text', text: JSON.stringify(finalize(plan)) }] } };
    },
};
