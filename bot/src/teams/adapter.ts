import { launchHeadlessBrowser } from '../core/browser';
import { attachWebAudioCapture, watchForMeetingEnd } from '../core/web-audio-capture';
import type { AdapterContext, AdapterSession, BotJob, MeetingAdapter } from '../core/types';

export class TeamsAdapter implements MeetingAdapter {
  platform = 'MICROSOFT_TEAMS' as const;

  matchesUrl(url: string): boolean {
    return /teams\.(microsoft|live)\.com|teams\.cloud\.microsoft/i.test(url);
  }

  async join(job: BotJob, ctx: AdapterContext): Promise<AdapterSession> {
    const bundle = await launchHeadlessBrowser(job.displayName);
    const { page } = bundle;
    let active = true;
    let endTimer: NodeJS.Timeout | null = null;

    try {
      await page.goto(job.joinUrl, { waitUntil: 'domcontentloaded', timeout: 60_000 });

      await page
        .locator('a:has-text("Continue on this browser"), button:has-text("Continue on this browser"), button:has-text("Use the web app instead")')
        .first()
        .click({ timeout: 10_000 })
        .catch(() => {});

      const nameInput = page.locator('input[placeholder*="name" i], input[data-tid="prejoin-display-name-input"], input#username').first();
      if (await nameInput.isVisible({ timeout: 15_000 }).catch(() => false)) await nameInput.fill(job.displayName);

      await page.locator('[data-tid="toggle-mute"], button[aria-label*="microphone" i]').first().click({ timeout: 3_000 }).catch(() => {});
      await page.locator('[data-tid="toggle-video"], button[aria-label*="camera" i]').first().click({ timeout: 3_000 }).catch(() => {});

      await page.locator('button:has-text("Join now"), [data-tid="prejoin-join-button"]').first().click({ timeout: 20_000 });

      ctx.emitEvent({ type: 'bot:joined', meetingId: job.meetingId, at: Date.now() });
      attachWebAudioCapture(page, ctx, job);
      endTimer = watchForMeetingEnd(
        page,
        /Meeting ended|You're not in the meeting|This meeting has ended|removed from the meeting/i,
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
        await page.locator('button[aria-label*="Leave" i], [data-tid="hangup-button"], button:has-text("Leave")').first().click({ timeout: 5_000 }).catch(() => {});
        await bundle.close();
      },
    };
  }
}
