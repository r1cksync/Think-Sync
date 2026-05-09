import { launchHeadlessBrowser } from '../core/browser';
import { attachWebAudioCapture, watchForMeetingEnd } from '../core/web-audio-capture';
import type { AdapterContext, AdapterSession, BotJob, MeetingAdapter } from '../core/types';

export class ZoomAdapter implements MeetingAdapter {
  platform = 'ZOOM' as const;

  matchesUrl(url: string): boolean {
    return /zoom\.us\/(j|wc|w|my)/i.test(url);
  }

  async join(job: BotJob, ctx: AdapterContext): Promise<AdapterSession> {
    const url = job.joinUrl
      .replace('/j/', '/wc/join/')
      .replace(/zoom\.us\/wc\/(\d+)$/, 'zoom.us/wc/join/$1');
    const bundle = await launchHeadlessBrowser(job.displayName);
    const { page } = bundle;
    let active = true;
    let endTimer: NodeJS.Timeout | null = null;

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
      await page.locator('button:has-text("Accept Cookies"), #onetrust-accept-btn-handler').first().click({ timeout: 3_000 }).catch(() => {});
      await page.locator('button:has-text("I Agree")').first().click({ timeout: 3_000 }).catch(() => {});

      const nameInput = page.locator('input#inputname, input[placeholder*="name" i], input[aria-label*="Your Name" i]').first();
      if (await nameInput.isVisible({ timeout: 10_000 }).catch(() => false)) await nameInput.fill(job.displayName);
      if (job.passcode) {
        await page.locator('input#inputpasscode, input[placeholder*="passcode" i]').first().fill(job.passcode).catch(() => {});
      }
      await page.locator('button:has-text("Join"), #joinBtn').first().click({ timeout: 20_000 }).catch(() => {});
      await page.locator('button[aria-label*="mute" i]').first().click({ timeout: 3_000 }).catch(() => {});
      await page.locator('button[aria-label*="stop video" i]').first().click({ timeout: 3_000 }).catch(() => {});
      await page.locator('button:has-text("Join Audio by Computer"), button:has-text("Join with Computer Audio")').first().click({ timeout: 10_000 }).catch(() => {});

      ctx.emitEvent({ type: 'bot:joined', meetingId: job.meetingId, at: Date.now() });
      attachWebAudioCapture(page, ctx, job);
      endTimer = watchForMeetingEnd(
        page,
        /This meeting has been ended|You have been removed|Meeting ended by host/i,
        () => { ctx.emitEvent({ type: 'bot:host_ended', meetingId: job.meetingId }); active = false; },
      );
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
        if (endTimer) clearInterval(endTimer);
        await page.locator('button[aria-label*="Leave" i], button:has-text("Leave")').first().click({ timeout: 5_000 }).catch(() => {});
        await page.locator('button:has-text("Leave Meeting")').first().click({ timeout: 3_000 }).catch(() => {});
        await bundle.close();
      },
    };
  }
}
