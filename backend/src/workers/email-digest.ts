/**
 * Daily/weekly email digest worker. Runs on a schedule, walks every active
 * user with notification preferences enabling digests, aggregates their open
 * action items + recent recaps, and dispatches via SES through `services/email.ts`.
 *
 * Schedule is driven by BullMQ repeatable jobs added in `workers/index.ts`.
 */
import { prisma } from '../db/prisma';
import { sendEmail } from '../services/email';
import { logger } from '../utils/logger';

interface UserPrefs {
  notifications?: {
    digest?: { cadence?: 'off' | 'daily' | 'weekly'; sendHour?: number };
  };
}

const APP_URL = process.env.APP_URL ?? 'https://app.thinksync.app';

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

function digestShell(userName: string, blocks: string): string {
  return `<!doctype html><html><body style="margin:0;font-family:Inter,system-ui,Arial,sans-serif;background:#fafafa;color:#111">
  <div style="max-width:600px;margin:0 auto;padding:32px 24px;background:#fff">
    <div style="font-weight:800;font-size:18px;margin-bottom:24px">
      <span style="display:inline-block;width:24px;height:24px;border-radius:6px;background:linear-gradient(135deg,#7c3aed,#06b6d4);vertical-align:middle;margin-right:8px"></span>
      ThinkSync digest
    </div>
    <h1 style="margin:0 0 8px;font-size:22px">Hi ${escapeHtml(userName)},</h1>
    <p style="margin:0 0 24px;color:#555">Here's what's on your plate.</p>
    ${blocks}
    <hr style="margin:32px 0;border:0;border-top:1px solid #eee"/>
    <p style="font-size:12px;color:#888"><a href="${APP_URL}/settings" style="color:#7c3aed">Manage digest preferences</a></p>
  </div>
  </body></html>`;
}

interface DigestData {
  openActionItems: { id: string; text: string; dueDate: Date | null; meetingTitle: string; meetingId: string }[];
  recentMeetings: { id: string; title: string; scheduledStart: Date | null }[];
  overdueCount: number;
}

async function gatherForUser(userId: string, orgId: string, sinceHours: number): Promise<DigestData> {
  const since = new Date(Date.now() - sinceHours * 3_600_000);

  // Open action items where the user is owner (matched by email).
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, name: true } });
  if (!user) return { openActionItems: [], recentMeetings: [], overdueCount: 0 };

  const items = await prisma.actionItem.findMany({
    where: {
      meeting: { orgId },
      ownerEmail: user.email,
      status: { in: ['OPEN', 'IN_PROGRESS'] },
    },
    include: { meeting: { select: { id: true, title: true } } },
    orderBy: [{ dueDate: 'asc' }],
    take: 25,
  });

  const recentMeetings = await prisma.meeting.findMany({
    where: { orgId, ownerId: userId, status: 'READY', actualEnd: { gte: since } },
    select: { id: true, title: true, scheduledStart: true },
    orderBy: { scheduledStart: 'desc' },
    take: 10,
  });

  const now = Date.now();
  const overdueCount = items.filter((i) => i.dueDate && i.dueDate.getTime() < now).length;

  return {
    openActionItems: items.map((i) => ({
      id: i.id, text: i.text, dueDate: i.dueDate, meetingTitle: i.meeting.title, meetingId: i.meeting.id,
    })),
    recentMeetings,
    overdueCount,
  };
}

function renderDigest(userName: string, data: DigestData): string {
  const blocks: string[] = [];

  if (data.openActionItems.length) {
    const rows = data.openActionItems.slice(0, 12).map((a) => {
      const due = a.dueDate ? new Date(a.dueDate).toLocaleDateString() : 'No due date';
      const overdue = a.dueDate && a.dueDate.getTime() < Date.now();
      const tone = overdue ? 'color:#dc2626;font-weight:600' : 'color:#666';
      return `<tr>
        <td style="padding:10px 0;border-bottom:1px solid #f0f0f0;font-size:14px">${escapeHtml(a.text)}<br/><span style="color:#888;font-size:12px">${escapeHtml(a.meetingTitle)}</span></td>
        <td style="padding:10px 0;border-bottom:1px solid #f0f0f0;font-size:12px;text-align:right;${tone}">${due}</td>
      </tr>`;
    }).join('');
    blocks.push(`<h2 style="font-size:16px;margin:0 0 8px">Action items (${data.openActionItems.length}${data.overdueCount ? `, <span style="color:#dc2626">${data.overdueCount} overdue</span>` : ''})</h2>
      <table style="width:100%;border-collapse:collapse;margin-bottom:24px">${rows}</table>`);
  }

  if (data.recentMeetings.length) {
    const rows = data.recentMeetings.map((m) => `<li style="margin-bottom:6px"><a href="${APP_URL}/meetings/${m.id}" style="color:#7c3aed;text-decoration:none">${escapeHtml(m.title)}</a></li>`).join('');
    blocks.push(`<h2 style="font-size:16px;margin:0 0 8px">Your recent meetings</h2><ul style="padding-left:20px;font-size:14px">${rows}</ul>`);
  }

  if (!blocks.length) {
    blocks.push('<p style="color:#666">Nothing on your plate right now. Enjoy the calm.</p>');
  }

  blocks.push(`<div style="margin-top:24px"><a href="${APP_URL}" style="display:inline-block;background:#7c3aed;color:#fff;padding:12px 18px;border-radius:999px;text-decoration:none;font-weight:600">Open ThinkSync</a></div>`);
  return digestShell(userName, blocks.join(''));
}

/**
 * Send digests to every user who opted in for the given cadence. Returns the
 * number of emails dispatched.
 */
export async function runDigest(cadence: 'daily' | 'weekly'): Promise<number> {
  const sinceHours = cadence === 'weekly' ? 24 * 7 : 24;
  const memberships = await prisma.membership.findMany({
    select: { userId: true, orgId: true, user: { select: { email: true, name: true, preferences: true } } },
    take: 5_000,
  });

  let sent = 0;
  for (const m of memberships) {
    const prefs = (m.user.preferences as UserPrefs | null) ?? {};
    if (prefs.notifications?.digest?.cadence !== cadence) continue;
    if (!m.user.email) continue;

    try {
      const data = await gatherForUser(m.userId, m.orgId, sinceHours);
      // Skip empty digests on weekdays — but always send the weekly summary.
      if (cadence === 'daily' && data.openActionItems.length === 0 && data.recentMeetings.length === 0) continue;
      const html = renderDigest(m.user.name ?? m.user.email, data);
      await sendEmail({
        to: m.user.email,
        subject: cadence === 'weekly' ? 'Your ThinkSync week ahead' : 'ThinkSync daily digest',
        html,
      });
      sent += 1;
    } catch (err) {
      logger.warn({ err, userId: m.userId }, 'digest send failed');
    }
  }
  logger.info({ cadence, sent }, 'digest run complete');
  return sent;
}
