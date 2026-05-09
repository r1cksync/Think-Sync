import type { Page } from 'playwright';
import type { AdapterContext, BotJob } from './types';

/**
 * Page-side script that wires every <video> element's MediaStream into a
 * 16kHz mono PCM16 ScriptProcessor and pushes encoded base64 frames back to
 * the Node side via `__thinksyncPushAudio`. Shared by Google Meet, Zoom web,
 * and Microsoft Teams adapters — the only thing that differs across platforms
 * is *which* `<video>` element carries the mixed conference audio, but since
 * we observe all of them and skip ones without audio tracks, the same code
 * works everywhere.
 */
export function attachWebAudioCapture(page: Page, ctx: AdapterContext, _job: BotJob): void {
  page
    .exposeFunction('__thinksyncPushAudio', (b64: string, ts: number) => {
      ctx.audioSink.push(Buffer.from(b64, 'base64'), ts);
    })
    .catch(() => {});

  page
    .evaluate(() => {
      const AC: typeof AudioContext = (window.AudioContext || (window as any).webkitAudioContext);
      const ac = new AC({ sampleRate: 16000 });
      const wired = new WeakSet<MediaStream>();

      function wire(stream: MediaStream) {
        if (wired.has(stream) || !stream.getAudioTracks().length) return;
        wired.add(stream);
        const src = ac.createMediaStreamSource(stream);
        const proc = ac.createScriptProcessor(2048, 1, 1);
        src.connect(proc);
        proc.connect(ac.destination);
        proc.onaudioprocess = (e) => {
          const f32 = e.inputBuffer.getChannelData(0);
          const i16 = new Int16Array(f32.length);
          for (let i = 0; i < f32.length; i++) {
            const s = Math.max(-1, Math.min(1, f32[i] ?? 0));
            i16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
          }
          let bin = '';
          const u8 = new Uint8Array(i16.buffer);
          for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i] ?? 0);
          (window as any).__thinksyncPushAudio?.(btoa(bin), performance.now());
        };
      }

      const obs = new MutationObserver(() => {
        document.querySelectorAll<HTMLVideoElement>('video,audio').forEach((el) => {
          const s = (el as any).srcObject as MediaStream | null;
          if (s) wire(s);
        });
      });
      obs.observe(document.body, { childList: true, subtree: true });

      // Also observe <audio> elements that Teams uses for room mixing.
      const origSet = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'srcObject');
      if (origSet?.set) {
        Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', {
          configurable: true,
          get: origSet.get,
          set(value: MediaStream | null) {
            origSet.set!.call(this, value);
            if (value) wire(value);
          },
        });
      }
    })
    .catch(() => {});
}

/**
 * Polls the page DOM for "meeting ended" / "you left" indicators across
 * platforms. Selectors are best-effort; if none match, the bot stays joined
 * until the orchestrator kills the job.
 */
export function watchForMeetingEnd(
  page: Page,
  selectors: RegExp,
  onEnd: () => void,
): NodeJS.Timeout {
  return setInterval(async () => {
    try {
      const txt = await page.locator('body').innerText({ timeout: 1_000 });
      if (selectors.test(txt)) onEnd();
    } catch {
      /* page closing */
    }
  }, 5_000);
}
