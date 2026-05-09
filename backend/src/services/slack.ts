/**
 * Slack notifier — posts meeting summary cards and action-item digests to a
 * connected Slack workspace via Block Kit. Uses incoming-webhook URL stored on
 * the Integration row (provider=SLACK).
 */
import { logger } from '../utils/logger';
import { prisma } from '../db/prisma';
import { decryptSecret } from './crypto';

interface MeetingSummary {
  meetingId: string;
  title: string;
  durationSec: number;
  participantCount: number;
  topThemes: string[];
  actionItems: { title: string; assigneeName: string | null }[];
  recapUrl: string;
}

interface SlackBlock {
  type: string;
  [key: string]: unknown;
}

function buildSummaryBlocks(s: MeetingSummary): SlackBlock[] {
  const minutes = Math.round(s.durationSec / 60);
  const blocks: SlackBlock[] = [
    { type: 'header', text: { type: 'plain_text', text: `Meeting recap: ${s.title}`.slice(0, 150) } },
    {
      type: 'section',
      fields: [
        { type: 'mrkdwn', text: `*Duration*\n${minutes} min` },
        { type: 'mrkdwn', text: `*Participants*\n${s.participantCount}` },
      ],
    },
  ];
  if (s.topThemes.length) {
    blocks.push({
      type: 'section',
      text: { type: 'mrkdwn', text: `*Top themes*\n${s.topThemes.slice(0, 5).map((t) => `• ${t}`).join('\n')}` },
    });
  }
  if (s.actionItems.length) {
    const lines = s.actionItems.slice(0, 8).map((a) => {
      const who = a.assigneeName ? ` _(${a.assigneeName})_` : '';
      return `• ${a.title}${who}`;
    });
    if (s.actionItems.length > 8) lines.push(`_+${s.actionItems.length - 8} more_`);
    blocks.push({ type: 'section', text: { type: 'mrkdwn', text: `*Action items*\n${lines.join('\n')}` } });
  }
  blocks.push({
    type: 'actions',
    elements: [{ type: 'button', text: { type: 'plain_text', text: 'View recap →' }, url: s.recapUrl, style: 'primary' }],
  });
  return blocks;
}

async function postToSlack(webhookUrl: string, body: { blocks: SlackBlock[]; text: string }): Promise<void> {
  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`slack webhook ${res.status}: ${text.slice(0, 200)}`);
  }
}

export async function postMeetingSummaryToSlack(orgId: string, summary: MeetingSummary): Promise<void> {
  const integration = await prisma.integration.findFirst({
    where: { orgId, provider: 'SLACK', status: 'ACTIVE' },
    select: { metadata: true, encryptedAccessToken: true },
  });
  if (!integration) {
    logger.info({ orgId, meetingId: summary.meetingId }, 'slack: no integration, skipping');
    return;
  }
  const meta = (integration.metadata as { incomingWebhookUrl?: string } | null) ?? {};
  // Slack incoming-webhook URL may be stored either in metadata (preferred) or
  // in the encrypted token column for older rows. Both paths are real.
  const webhookUrl = meta.incomingWebhookUrl ?? (integration.encryptedAccessToken ? await decryptSecret(integration.encryptedAccessToken) : null);
  if (!webhookUrl) return;

  await postToSlack(webhookUrl, {
    blocks: buildSummaryBlocks(summary),
    text: `Meeting recap: ${summary.title}`, // fallback for notifications
  });
}

// Exported for unit testing.
export const _internal = { buildSummaryBlocks };
