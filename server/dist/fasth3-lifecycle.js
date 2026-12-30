/** Local FastH3 scenes: keep the native render, deliver the storyboard length and record both files. */
import * as fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { checkFasth3VoiceReplay } from './fasth3-omni.js';
import { mediaHash, resolveOutputFile } from './media-utils.js';
import { atomicJson } from './routing-files.js';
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
    const result = await dispatch(plan.tool, { ...plan.args, outputPath: folder, filename: 'native.mp4' });
    if (result.isError)
        return result;
    const delivered = finalize(plan);
    return { content: [{ type: 'text', text: JSON.stringify(delivered) }] };
}
function finalize(plan) {
    const { target, raw, receipt } = fasth3Files(plan);
    if (fs.existsSync(receipt))
        return verifyDelivery(plan);
    const scene = plan.sceneRequest;
    const duration = scene.frameCount / scene.fps;
    const inspect = (file, frames) => {
        const report = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries',
            'stream=codec_type,width,height,nb_frames,avg_frame_rate,duration', '-of', 'json', file], { encoding: 'utf8' }));
        const video = report.streams.find((stream) => stream.codec_type === 'video');
        const audio = report.streams.find((stream) => stream.codec_type === 'audio');
        if (Number(video?.nb_frames) !== frames || video?.avg_frame_rate !== '24/1' ||
            video.width !== plan.args.width || video.height !== plan.args.height ||
            !audio || !Number.isFinite(Number(audio.duration)) || Number(audio.duration) < frames / scene.fps - 0.05)
            throw new Error('FastH3 output differs from the approved picture or audio timing');
    };
    inspect(raw, Number(plan.args.numFrames));
    const scratch = fs.mkdtempSync(path.join(path.dirname(target), '.fasth3-delivery-'));
    const temporary = path.join(scratch, 'delivery.mp4');
    try {
        if (scene.frameCount !== plan.args.numFrames) {
            execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-n', '-i', raw, '-map', '0:v:0', '-map', '0:a:0',
                '-t', String(duration), '-c:v', 'libx264', '-crf', '16', '-preset', 'fast', '-c:a', 'aac', '-b:a', '192k',
                '-movflags', '+faststart', temporary], { timeout: 120_000 });
            inspect(temporary, scene.frameCount);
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
    const delivered = { success: true, path: target, nativePath: raw, model: plan.args.model,
        planId: plan.id, requestId: plan.requestId, frames: scene.frameCount, nativeFrames: plan.args.numFrames,
        fps: scene.fps, width: plan.args.width, height: plan.args.height, hasAudio: true, durationSeconds: duration,
        voiceReferenceCheck: checkFasth3VoiceReplay(target, (plan.voiceContinuity?.speakers ?? []).flatMap(s => s.reference && s.audioIndex ? [{ ...s.reference, audioIndex: s.audioIndex, speaker: s.speaker }] : [])),
        deployment: plan.mlxDeployment, inputs: plan.inputs, sha256: mediaHash(target), nativeSha256: mediaHash(raw) };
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
