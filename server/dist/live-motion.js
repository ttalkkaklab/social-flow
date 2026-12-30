import { openSync, closeSync, readSync, statSync, rmSync } from 'node:fs';
import { WIDTH, HEIGHT } from './live-character.js';
const FRAME_BYTES = WIDTH * HEIGHT * 3;
export class MotionFrames {
    path;
    remove;
    frameBytes;
    count;
    file;
    constructor(path, remove = false, frameBytes = FRAME_BYTES) {
        this.path = path;
        this.remove = remove;
        this.frameBytes = frameBytes;
        this.count = statSync(path).size / this.frameBytes;
        if (!Number.isInteger(this.count) || this.count < 1)
            throw Error('Incomplete motion frame data');
        this.file = openSync(path, 'r');
    }
    at(index) {
        const frame = Buffer.allocUnsafe(this.frameBytes);
        if (readSync(this.file, frame, 0, frame.length, index * this.frameBytes) !== frame.length)
            throw Error('Motion frame unavailable');
        return frame;
    }
    close() {
        if (this.file < 0)
            return;
        closeSync(this.file);
        this.file = -1;
        if (this.remove)
            rmSync(this.path, { force: true });
    }
}
