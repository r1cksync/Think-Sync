import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { logger } from '../utils/logger';

const ses = new SESClient({ region: process.env.AWS_REGION ?? 'us-east-1' });
const FROM = process.env.SES_FROM_ADDRESS ?? 'ThinkSync <noreply@thinksync.ai>';

export async function sendEmail(opts: {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
}) {
  if (!process.env.SES_FROM_ADDRESS && process.env.NODE_ENV === 'production') {
    throw new Error('SES_FROM_ADDRESS not set');
  }
  const ToAddresses = Array.isArray(opts.to) ? opts.to : [opts.to];
  try {
    await ses.send(
      new SendEmailCommand({
        Source: FROM,
        Destination: { ToAddresses },
        ReplyToAddresses: opts.replyTo ? [opts.replyTo] : undefined,
        Message: {
          Subject: { Data: opts.subject, Charset: 'UTF-8' },
          Body: {
            Html: { Data: opts.html, Charset: 'UTF-8' },
            Text: { Data: opts.text ?? stripHtml(opts.html), Charset: 'UTF-8' },
          },
        },
      }),
    );
  } catch (err) {
    logger.error({ err, to: ToAddresses }, 'ses send failed');
    throw err;
  }
}

function stripHtml(s: string) {
  return s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

export const Templates = {
  recap(meetingTitle: string, summary: string, reportUrl: string) {
    return {
      subject: `Recap: ${meetingTitle}`,
      html: shell(`
        <h1 style="margin:0 0 16px">Meeting recap</h1>
        <p style="font-size:14px;color:#555">${escape(meetingTitle)}</p>
        <div style="margin:16px 0;padding:16px;background:#f6f7fb;border-radius:12px">${escape(summary).replace(/\n/g, '<br/>')}</div>
        <a href="${reportUrl}" style="display:inline-block;background:#7c3aed;color:#fff;padding:12px 18px;border-radius:999px;text-decoration:none;font-weight:600">View full report</a>
      `),
    };
  },
  invite(orgName: string, inviterName: string, joinUrl: string) {
    return {
      subject: `${inviterName} invited you to ${orgName} on ThinkSync`,
      html: shell(`
        <h1 style="margin:0 0 12px">You're invited</h1>
        <p>${escape(inviterName)} has invited you to join <b>${escape(orgName)}</b> on ThinkSync.</p>
        <a href="${joinUrl}" style="display:inline-block;background:#7c3aed;color:#fff;padding:12px 18px;border-radius:999px;text-decoration:none;font-weight:600;margin-top:16px">Accept invite</a>
      `),
    };
  },
  followup(meetingTitle: string, items: { text: string; owner?: string }[], reportUrl: string) {
    const li = items.map((i) => `<li>${escape(i.text)}${i.owner ? ` <span style="color:#7c3aed">— ${escape(i.owner)}</span>` : ''}</li>`).join('');
    return {
      subject: `Follow-ups from ${meetingTitle}`,
      html: shell(`
        <h1 style="margin:0 0 12px">Action items</h1>
        <p>From <b>${escape(meetingTitle)}</b></p>
        <ul style="font-size:15px;line-height:1.6">${li}</ul>
        <a href="${reportUrl}" style="display:inline-block;background:#7c3aed;color:#fff;padding:12px 18px;border-radius:999px;text-decoration:none;font-weight:600">Open report</a>
      `),
    };
  },
};

function shell(inner: string) {
  return `<!doctype html><html><body style="margin:0;font-family:Inter,system-ui,Arial,sans-serif;background:#fff;color:#111">
    <div style="max-width:560px;margin:0 auto;padding:32px 24px">
      <div style="font-weight:800;font-size:18px;margin-bottom:24px">
        <span style="display:inline-block;width:24px;height:24px;border-radius:6px;background:linear-gradient(135deg,#7c3aed,#06b6d4);vertical-align:middle;margin-right:8px"></span>
        ThinkSync
      </div>
      ${inner}
      <hr style="margin:32px 0;border:0;border-top:1px solid #e5e7eb"/>
      <p style="font-size:12px;color:#777">You're receiving this because your team uses ThinkSync. <a href="${process.env.APP_URL}/settings" style="color:#7c3aed">Manage notifications</a>.</p>
    </div>
  </body></html>`;
}

function escape(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
