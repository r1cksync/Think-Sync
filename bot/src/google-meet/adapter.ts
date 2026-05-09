import { launchHeadlessBrowser, type BrowserBundle } from '../core/browser';
import type { AdapterContext, AdapterSession, BotJob, MeetingAdapter } from '../core/types';

export class GoogleMeetAdapter implements MeetingAdapter {
  platform = 'GOOGLE_MEET' as const;

  matchesUrl(url: string): boolean {
    return /meet\.google\.com\//i.test(url);
  }

  async join(job: BotJob, ctx: AdapterContext): Promise<AdapterSession> {
    const bundle = await launchHeadlessBrowser(job.displayName);
    const { page } = bundle;
    let active = true;

    try {
      await page.goto(job.joinUrl, { waitUntil: 'networkidle', timeout: 60_000 });
      const nameInput = page.locator('input[aria-label="Your name"], input[placeholder*="name" i]').first();
      if (await nameInput.isVisible({ timeout: 8_000 }).catch(() => false)) {
        await nameInput.fill(job.displayName);
      }
      const askButton = page.locator('button:has-text("Ask to join"), button:has-text("Join now"), [role="button"]:has-text("Ask")').first();
      await askButton.click({ timeout: 30_000 }).catch(() => {});
      ctx.emitEvent({ type: 'bot:joined', meetingId: job.meetingId, at: Date.now() });
      this.attachMediaCapture(bundle, ctx, job);
      this.watchForEnd(bundle, ctx, job, () => { active = false; });
    } catch (e) {
      ctx.emitEvent({ type: 'bot:error', meetingId: job.meetingId, message: (e as Error).message });
      await bundle.close();
      active = false;
      throw e;
    }

    return {
      isActive: () => active,
      leave: async () => {
        active = false;
        await page.locator('button[aria-label*="Leave call" i]').click({ timeout: 5_000 }).catch(() => {});
        await bundle.close();
      },
    };
  }

  private attachMediaCapture(bundle: BrowserBundle, ctx: AdapterContext, job: BotJob): void {
    bundle.page.exposeFunction('__thinksyncPushAudio', (b64: string, ts: number) => {
      ctx.audioSink.push(Buffer.from(b64, 'base64'), ts);
    }).catch(() => {});
    bundle.page.evaluate(() => {
      const ctxAudio = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      const observer = new MutationObserver(() => {
        document.querySelectorAll<HTMLVideoElement>('video').forEach((v) => {
          if ((v as any).__thinksyncWired || !v.srcObject) return;
          (v as any).__thinksyncWired = true;
          const stream = v.srcObject as MediaStream;
          if (!stream.getAudioTracks().length) return;
          const src = ctxAudio.createMediaStreamSource(stream);
          const proc = ctxAudio.createScriptProcessor(2048, 1, 1);
          src.connect(proc);
          proc.connect(ctxAudio.destination);
          proc.onaudioprocess = (e) => {
            const f32 = e.inputBuffer.getChannelData(0);
            const i16 = new Int16Array(f32.length);
            for (let i = 0; i < f32.length; i++) i16[i] = Math.max(-32768, Math.min(32767, f32[i] * 32768));
            const b64 = btoa(String.fromCharCode(...new Uint8Array(i16.buffer)));
            (window as any).__thinksyncPushAudio?.(b64, performance.now());
          };
        });
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }).catch(() => {});
  }

  private watchForEnd(bundle: BrowserBundle, ctx: AdapterContext, job: BotJob, onEnd: () => void): void {
    const interval = setInterval(async () => {
      const ended = await bundle.page
        .locator('text=/you left the meeting|meeting ended|removed from the meeting/i')
        .first()
        .isVisible()
        .catch(() => false);
      if (ended) {
        ctx.emitEvent({ type: 'bot:host_ended', meetingId: job.meetingId });
        clearInterval(interval);
        onEnd();
      }
    }, 5_000);
  }
}
