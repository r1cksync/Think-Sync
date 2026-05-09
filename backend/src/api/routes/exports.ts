import { Router } from 'express';
import { prisma } from '../../db/prisma';
import type { AuthedRequest } from '../middleware/auth';

/**
 * Meeting export endpoints. Streams Markdown / JSON / VTT directly. Larger
 * formats (PDF, DOCX) are produced asynchronously by the analytics-finalizer
 * worker and downloaded from S3 via a presigned URL.
 */
export const exportsRouter: Router = Router({ mergeParams: true });

exportsRouter.get('/:meetingId/export.md', async (req: AuthedRequest, res, next) => {
  try {
    const meeting = await prisma.meeting.findFirst({
      where: { id: req.params.meetingId, orgId: req.orgId! },
      include: {
        analytics: true,
        chapters: { orderBy: { index: 'asc' } },
        actionItems: { orderBy: { createdAt: 'asc' } },
        keyQuestions: true,
        participants: true,
      },
    });
    if (!meeting) return res.status(404).json({ error: 'not found' });

    const lines: string[] = [];
    lines.push(`# ${meeting.title}`);
    lines.push('');
    lines.push(`*${new Date(meeting.scheduledStart).toLocaleString()} — ${meeting.platform}*`);
    lines.push('');
    if (meeting.analytics?.summary) {
      lines.push('## Summary');
      lines.push(meeting.analytics.summary);
      lines.push('');
    }
    if (meeting.chapters.length) {
      lines.push('## Chapters');
      for (const c of meeting.chapters) {
        lines.push(`- **${c.title}** (${msToTimecode(c.startMs)}–${msToTimecode(c.endMs)})`);
        if (c.description) lines.push(`  ${c.description}`);
      }
      lines.push('');
    }
    if (meeting.actionItems.length) {
      lines.push('## Action items');
      for (const a of meeting.actionItems) {
        const owner = a.ownerEmail ? ` — _${a.ownerEmail}_` : '';
        const due = a.dueAt ? ` (due ${a.dueAt.toISOString().slice(0, 10)})` : '';
        lines.push(`- [ ] ${a.title}${owner}${due}`);
      }
      lines.push('');
    }
    if (meeting.keyQuestions.length) {
      lines.push('## Key questions');
      for (const q of meeting.keyQuestions) {
        lines.push(`- **Q:** ${q.question}`);
        if (q.proposedAnswer) lines.push(`  **A:** ${q.proposedAnswer}`);
      }
    }

    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${slug(meeting.title)}.md"`);
    res.send(lines.join('\n'));
  } catch (err) { next(err); }
});

exportsRouter.get('/:meetingId/export.json', async (req: AuthedRequest, res, next) => {
  try {
    const meeting = await prisma.meeting.findFirst({
      where: { id: req.params.meetingId, orgId: req.orgId! },
      include: {
        analytics: true, chapters: true, actionItems: true, keyQuestions: true,
        highlights: true, participants: true,
      },
    });
    if (!meeting) return res.status(404).json({ error: 'not found' });
    res.json(meeting);
  } catch (err) { next(err); }
});

function msToTimecode(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0
    ? `${h}:${pad(m)}:${pad(s)}`
    : `${m}:${pad(s)}`;
}
function pad(n: number): string { return n < 10 ? `0${n}` : String(n); }
function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'meeting';
}
