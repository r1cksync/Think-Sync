import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma';
import type { AuthedRequest } from '../middleware/auth';

export const actionItemsRouter: Router = Router();

actionItemsRouter.get('/', async (req: AuthedRequest, res, next) => {
  try {
    const { filter = 'open', q } = z
      .object({ filter: z.enum(['all', 'open', 'mine', 'overdue']).optional(), q: z.string().optional() })
      .parse(req.query);

    const baseWhere: Record<string, unknown> = {
      meeting: { orgId: req.orgId! },
    };
    if (filter === 'open') Object.assign(baseWhere, { status: { in: ['OPEN', 'IN_PROGRESS'] } });
    if (filter === 'overdue') Object.assign(baseWhere, { status: { in: ['OPEN', 'IN_PROGRESS'] }, dueDate: { lt: new Date() } });
    if (filter === 'mine') {
      const me = await prisma.user.findUnique({ where: { id: req.userId! }, select: { email: true } });
      if (me?.email) Object.assign(baseWhere, { ownerEmail: me.email });
    }

    const rows = await prisma.actionItem.findMany({
      where: baseWhere as any,
      include: { meeting: { select: { id: true, title: true } } },
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }],
      take: 200,
    });

    const items = rows
      .filter((r) => !q || `${r.text} ${r.meeting.title} ${r.ownerEmail ?? ''}`.toLowerCase().includes(q.toLowerCase()))
      .map((r) => {
        const links = Array.isArray(r.externalLinks) ? (r.externalLinks as Array<{ url?: string }>) : [];
        return {
          id: r.id,
          title: r.text,
          description: null,
          ownerEmail: r.ownerEmail,
          dueAt: r.dueDate,
          completedAt: r.status === 'DONE' ? r.dueDate ?? null : null,
          priority: derivePriority(r.dueDate, r.status),
          meetingId: r.meeting.id,
          meetingTitle: r.meeting.title,
          externalUrl: links[0]?.url ?? null,
        };
      });

    res.json({ items });
  } catch (err) {
    next(err);
  }
});

actionItemsRouter.patch('/:id', async (req: AuthedRequest, res, next) => {
  try {
    const body = z.object({ completed: z.boolean().optional(), status: z.enum(['OPEN', 'IN_PROGRESS', 'DONE', 'DROPPED']).optional() }).parse(req.body);
    const item = await prisma.actionItem.findFirst({
      where: { id: req.params.id, meeting: { orgId: req.orgId! } },
      select: { id: true },
    });
    if (!item) return res.status(404).json({ error: 'not_found' });

    const data: Record<string, unknown> = {};
    if (body.status) data.status = body.status;
    if (body.completed === true) data.status = 'DONE';
    if (body.completed === false) data.status = 'OPEN';

    await prisma.actionItem.update({ where: { id: item.id }, data: data as any });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

function derivePriority(dueDate: Date | null, status: string): 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT' {
  if (status === 'DONE') return 'LOW';
  if (!dueDate) return 'MEDIUM';
  const hours = (dueDate.getTime() - Date.now()) / 3_600_000;
  if (hours < 0) return 'URGENT';
  if (hours < 24) return 'HIGH';
  if (hours < 72) return 'MEDIUM';
  return 'LOW';
}
