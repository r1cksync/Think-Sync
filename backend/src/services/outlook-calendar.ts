/**
 * Outlook / Microsoft 365 Calendar adapter.
 *
 * Watches the connected user's calendar for upcoming meetings, and for each
 * one that has a Teams/Zoom/Meet URL we recognise, schedules a bot to join
 * automatically at start time minus a small lead.
 *
 * This is a lightweight wrapper over Microsoft Graph
 * (https://graph.microsoft.com/v1.0/me/calendarView). Tokens are obtained via
 * the existing OAuth helper which already speaks Microsoft's auth flow for the
 * Teams adapter.
 */
import { logger } from '../utils/logger';
import { dispatchBot } from './bot-dispatch';
import { prisma } from '../db/prisma';
import { getValidAccessToken } from './oauth';

const GRAPH = 'https://graph.microsoft.com/v1.0';
const LEAD_MS = 60_000; // join 1 minute before start

interface OutlookEvent {
  id: string;
  subject: string;
  start: { dateTime: string; timeZone: string };
  end: { dateTime: string; timeZone: string };
  organizer: { emailAddress: { address: string; name: string } };
  attendees: { emailAddress: { address: string; name: string } }[];
  onlineMeeting?: { joinUrl: string };
  bodyPreview?: string;
  isCancelled?: boolean;
}

const ZOOM_RE = /https:\/\/[a-z0-9.-]*zoom\.us\/[^"'\s]+/i;
const MEET_RE = /https:\/\/meet\.google\.com\/[a-z-]{10,}/i;
const TEAMS_RE = /https:\/\/teams\.microsoft\.com\/[^"'\s]+/i;

function detectPlatform(ev: OutlookEvent): { platform: 'TEAMS' | 'ZOOM' | 'GOOGLE_MEET'; joinUrl: string } | null {
  if (ev.onlineMeeting?.joinUrl) return { platform: 'TEAMS', joinUrl: ev.onlineMeeting.joinUrl };
  const blob = `${ev.bodyPreview ?? ''}`;
  const teams = blob.match(TEAMS_RE)?.[0];
  if (teams) return { platform: 'TEAMS', joinUrl: teams };
  const zoom = blob.match(ZOOM_RE)?.[0];
  if (zoom) return { platform: 'ZOOM', joinUrl: zoom };
  const meet = blob.match(MEET_RE)?.[0];
  if (meet) return { platform: 'GOOGLE_MEET', joinUrl: meet };
  return null;
}

export async function syncOutlookCalendar(userId: string, orgId: string): Promise<{ scanned: number; scheduled: number }> {
  const token = await getValidAccessToken(orgId, 'MICROSOFT_365');
  if (!token) {
    logger.info({ userId }, 'outlook: no token, skipping');
    return { scanned: 0, scheduled: 0 };
  }

  const start = new Date();
  const end = new Date(start.getTime() + 24 * 3_600_000);
  const url = `${GRAPH}/me/calendarView?startDateTime=${start.toISOString()}&endDateTime=${end.toISOString()}&$select=id,subject,start,end,organizer,attendees,onlineMeeting,bodyPreview,isCancelled&$top=200`;

  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  if (!res.ok) {
    logger.warn({ status: res.status, userId }, 'outlook fetch failed');
    return { scanned: 0, scheduled: 0 };
  }
  const data = (await res.json()) as { value: OutlookEvent[] };
  const events = data.value ?? [];

  let scheduled = 0;
  for (const ev of events) {
    if (ev.isCancelled) continue;
    const detection = detectPlatform(ev);
    if (!detection) continue;

    // Idempotency: don't double-schedule the same external meeting.
    const existing = await prisma.meeting.findFirst({
      where: { orgId, externalMeetingId: ev.id },
      select: { id: true },
    });
    if (existing) continue;

    const meeting = await prisma.meeting.create({
      data: {
        orgId,
        ownerId: userId,
        title: ev.subject || 'Untitled meeting',
        platform: detection.platform,
        externalMeetingId: ev.id,
        joinUrl: detection.joinUrl,
        scheduledStart: new Date(ev.start.dateTime + 'Z'),
        scheduledEnd: new Date(ev.end.dateTime + 'Z'),
        status: 'SCHEDULED',
      },
    });

    const joinAt = new Date(meeting.scheduledStart!.getTime() - LEAD_MS);
    logger.info({ meetingId: meeting.id, joinAt }, 'outlook: scheduled bot');
    await dispatchBot(meeting).catch((err) => {
      logger.warn({ err, meetingId: meeting.id }, 'bot dispatch failed');
    });
    scheduled += 1;
  }
  return { scanned: events.length, scheduled };
}

/** Poll loop, run from worker process. */
export async function startOutlookCalendarSync(intervalMs = 5 * 60_000): Promise<void> {
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      const integrations = await prisma.integration.findMany({
        where: { provider: 'MICROSOFT_365', status: 'ACTIVE' },
        select: { installedById: true, orgId: true },
        take: 500,
      });
      for (const i of integrations) {
        // eslint-disable-next-line no-await-in-loop
        await syncOutlookCalendar(i.installedById, i.orgId).catch((err) => logger.warn({ err, userId: i.installedById }, 'outlook sync failed'));
      }
    } catch (err) {
      logger.error({ err }, 'outlook poller error');
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}
