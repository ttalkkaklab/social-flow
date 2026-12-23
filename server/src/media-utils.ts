/**
 * Generated-media file utilities (images, video, audio).
 *
 * Handles path validation (traversal blocking + extension whitelist) and saving base64
 * images and audio.
 */

import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { z } from 'zod';

export const mediaHash = (file: string) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

/** Allowed file extensions (per module) */
export const ALLOWED_EXTENSIONS = {
  image: ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp'],
  video: ['.mp4', '.webm', '.mov', '.avi'],
  audio: ['.wav', '.mp3', '.ogg', '.webm', '.aac', '.flac'],
  json: ['.json'],
  mesh: ['.glb'],
} as const;

/**
 * Validates that a file path is safe.
 *
 * - Blocks path traversal (../) attacks.
 * - Lets only allowed extensions through.
 */
export function validateFilePath(
  filePath: string,
  options?: { allowedExtensions?: readonly string[] },
): void {
  const resolved = path.resolve(filePath);

  // check for the path traversal pattern
  if (filePath.includes('..')) {
    throw new Error(`Path traversal detected: ${filePath}`);
  }

  // check against the extension whitelist
  if (options?.allowedExtensions) {
    const ext = path.extname(resolved).toLowerCase();
    if (!options.allowedExtensions.includes(ext)) {
      throw new Error(
        `File extension "${ext}" is not allowed. Allowed: ${options.allowedExtensions.join(', ')}`,
      );
    }
  }
}

/**
 * Wraps container-less 16-bit raw PCM in a WAV.
 *
 * This folds the identical header-building code TTS (mono 24kHz) and music (stereo 48kHz)
 * each carried into one parameterized function — only channel count and sample rate differ.
 */
export function pcmToWav(pcmData: Buffer, sampleRate: number, numChannels: number): Buffer {
  return createRequire(import.meta.url)('../../skills/_shared/audio-signal.js').pcmToWav(pcmData,sampleRate,numChannels);
}

/**
 * Safely assembles the save path for generated media (creates the directory too).
 *
 * filename must be a bare file name — path.join normalizes `../` away, so validating after
 * assembly can't catch traversal. The separator itself has to be rejected.
 */
export function resolveOutputFile(
  outputDir: string,
  filename: string,
  kind: keyof typeof ALLOWED_EXTENSIONS,
): string {
  if (/[/\\]/.test(filename) || filename.includes('..')) {
    throw new Error(`filename must be a bare file name without path separators: "${filename}"`);
  }
  validateFilePath(filename, { allowedExtensions: ALLOWED_EXTENSIONS[kind] });

  const dir = path.resolve(outputDir);
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, filename);
}

/** Saves a generated media buffer to <directory>/<filename> and returns the absolute path. */
export function saveMediaFile(
  outputDir: string,
  filename: string,
  data: Buffer,
  kind: keyof typeof ALLOWED_EXTENSIONS,
): string {
  const fullPath = resolveOutputFile(outputDir, filename, kind);
  fs.writeFileSync(fullPath, data);
  return fullPath;
}

/** Audio-only shorthand — used by the TTS and music clients. */
export function saveAudioFile(outputDir: string, filename: string, data: Buffer): string {
  return saveMediaFile(outputDir, filename, data, 'audio');
}

/**
 * zod schema for the filename argument — applies the same rules as resolveOutputFile,
 * but **before the call**.
 *
 * With validation only at save time, a generation that takes 1-6 minutes finishes
 * completely before the filename gets rejected, throwing away the time and the money.
 * Save-time validation stays as the backstop.
 */
export function bareFilenameSchema(kind: keyof typeof ALLOWED_EXTENSIONS) {
  const allowed = ALLOWED_EXTENSIONS[kind];
  return z
    .string()
    .min(1)
    .refine((name) => !/[/\\]/.test(name) && !name.includes('..'), {
      message: 'filename must be a bare file name without path separators (use outputPath for the directory)',
    })
    .refine((name) => (allowed as readonly string[]).includes(path.extname(name).toLowerCase()), {
      message: `filename extension must be one of: ${allowed.join(', ')}`,
    });
}

/** Determines the input media MIME type from the file extension. */
export function mimeFromExtension(filePath: string, kind: 'image' | 'video'): string {
  const ext = path.extname(filePath).toLowerCase();
  if (kind === 'image') {
    return ext === '.png' ? 'image/png'
      : ext === '.gif' ? 'image/gif'
      : ext === '.webp' ? 'image/webp'
      : 'image/jpeg';
  }
  return ext === '.webm' ? 'video/webm'
    : ext === '.mov' ? 'video/quicktime'
    : 'video/mp4';
}
