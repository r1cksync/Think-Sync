import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma';
import type { AuthedRequest } from '../middleware/auth';

/**
 * Threaded comments on a meeting recap. Comments may be anchored to a
 * specific timestamp in the recording (`anchorMs`) so the UI can render an
 * inline pin in the transcript.
 */
export const commentsRouter: Router = Router({ mergeParams: true });

commentsRouter.get('/:meetingId/comments', async (req: AuthedRequest, res, next) => {
  try {
    const { meetingId } = req.params;
    const meeting = await prisma.meeting.findFirst({ where: { id: meetingId, orgId: req.orgId! }, select: { id: true } });
    if (!meeting) return res.status(404).json({ error: 'meeting not found' });

    const comments = await prisma.comment.findMany({
      where: { meetingId, orgId: req.orgId! },
      orderBy: { createdAt: 'asc' },
      take: 500,
    });
    res.json({ items: comments });
  } catch (err) { next(err); }
});

const CreateSchema = z.object({
  body: z.string().min(1).max(10_000),
  anchorMs: z.number().int().nonnegative().optional(),
  parentId: z.string().uuid().optional(),
});

commentsRouter.post('/:meetingId/comments', async (req: AuthedRequest, res, next) => {
  try {
    const parsed = CreateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'invalid', issues: parsed.error.issues });
    const { meetingId } = req.params;

    const meeting = await prisma.meeting.findFirst({ where: { id: meetingId, orgId: req.orgId! }, select: { id: true } });
    if (!meeting) return res.status(404).json({ error: 'meeting not found' });

    const comment = await prisma.comment.create({
      data: {
        orgId: req.orgId!,
        meetingId,
        authorId: req.userId!,
        body: parsed.data.body,
        anchorMs: parsed.data.anchorMs ?? null,
        parentId: parsed.data.parentId ?? null,
      },
    });
    res.status(201).json(comment);
  } catch (err) { next(err); }
});

const PatchSchema = z.object({
  body: z.string().min(1).max(10_000).optional(),
  resolved: z.boolean().optional(),
});

commentsRouter.patch('/:meetingId/comments/:commentId', async (req: AuthedRequest, res, next) => {
  try {
    const parsed = PatchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'invalid' });

    const comment = await prisma.comment.findFirst({
      where: { id: req.params.commentId, meetingId: req.params.meetingId, orgId: req.orgId! },
    });
    if (!comment) return res.status(404).json({ error: 'comment not found' });
    if (comment.authorId !== req.userId && parsed.data.body !== undefined) {
      return res.status(403).json({ error: 'cannot edit other users comments' });
    }

    const updated = await prisma.comment.update({
      where: { id: comment.id },
      data: {
        ...(parsed.data.body !== undefined ? { body: parsed.data.body } : {}),
        ...(parsed.data.resolved === true ? { resolvedAt: new Date() } : {}),
        ...(parsed.data.resolved === false ? { resolvedAt: null } : {}),
      },
    });
    res.json(updated);
  } catch (err) { next(err); }
});

commentsRouter.delete('/:meetingId/comments/:commentId', async (req: AuthedRequest, res, next) => {
  try {
    const comment = await prisma.comment.findFirst({
      where: { id: req.params.commentId, meetingId: req.params.meetingId, orgId: req.orgId! },
    });
    if (!comment) return res.status(404).json({ error: 'not found' });
    if (comment.authorId !== req.userId) return res.status(403).json({ error: 'forbidden' });
    await prisma.comment.delete({ where: { id: comment.id } });
    res.status(204).send();
  } catch (err) { next(err); }
});
