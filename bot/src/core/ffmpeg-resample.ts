import { spawn } from 'node:child_process';

/**
 * Resamples raw PCM audio using ffmpeg. Used as a fallback for platforms whose
 * ScriptProcessor delivers a sample rate other than 16kHz (some Zoom WebRTC
 * builds), or when we capture system audio via a virtual sink at 48kHz.
 *
 * Both input and output are signed-16-bit little-endian mono PCM.
 */
export function resamplePcm(input: Buffer, fromHz: number, toHz: number): Promise<Buffer> {
  if (fromHz === toHz) return Promise.resolve(input);
  return new Promise((resolve, reject) => {
    const ff = spawn(
      'ffmpeg',
      [
        '-hide_banner', '-loglevel', 'error',
        '-f', 's16le', '-ac', '1', '-ar', String(fromHz), '-i', 'pipe:0',
        '-f', 's16le', '-ac', '1', '-ar', String(toHz), 'pipe:1',
      ],
      { stdio: ['pipe', 'pipe', 'pipe'] },
    );
    const chunks: Buffer[] = [];
    ff.stdout.on('data', (c) => chunks.push(c));
    let err = '';
    ff.stderr.on('data', (c) => { err += c.toString(); });
    ff.on('error', reject);
    ff.on('close', (code) => {
      if (code === 0) resolve(Buffer.concat(chunks));
      else reject(new Error(`ffmpeg exited ${code}: ${err}`));
    });
    ff.stdin.end(input);
  });
}
