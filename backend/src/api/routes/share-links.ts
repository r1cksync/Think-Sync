import { Router } from 'express';
import { z } from 'zod';
import { randomBytes, createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../../db/prisma';
import type { AuthedRequest } from '../middleware/auth';

export const shareLinksRouter: Router = Router({ mergeParams: true });

const CreateSchema = z.object({
  expiresInDays: z.number().int().min(1).max(365).optional(),
  password: z.string().min(4).max(100).optional(),
  allowChat: z.boolean().default(false),
});

shareLinksRouter.post('/:meetingId/share-links', async (req: AuthedRequest, res, next) => {
  try {
    const parsed = CreateSchema.safeParse(req.body ?? {});
    if (!parsed.success) return res.status(400).json({ error: 'invalid' });

    const meeting = await prisma.meeting.findFirst({ where: { id: req.params.meetingId, orgId: req.orgId! } });
    if (!meeting) return res.status(404).json({ error: 'not found' });

    const token = randomBytes(24).toString('base64url');
    const passwordHash = parsed.data.password ? await bcrypt.hash(parsed.data.password, 10) : null;
    const link = await prisma.shareLink.create({
      data: {
        orgId: req.orgId!,
        meetingId: meeting.id,
        token,
        createdById: req.userId!,
        passwordHash,
        allowChat: parsed.data.allowChat,
        expiresAt: parsed.data.expiresInDays
          ? new Date(Date.now() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000)
          : null,
      },
    });
    res.status(201).json({
      id: link.id,
      url: `${process.env.APP_URL ?? ''}/share/${token}`,
      expiresAt: link.expiresAt,
      allowChat: link.allowChat,
      hasPassword: !!passwordHash,
    });
  } catch (err) { next(err); }
});

shareLinksRouter.get('/:meetingId/share-links', async (req: AuthedRequest, res, next) => {
  try {
    const links = await prisma.shareLink.findMany({
      where: { meetingId: req.params.meetingId, orgId: req.orgId!, revokedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    res.json({
      items: links.map((l) => ({
        id: l.id,
        url: `${process.env.APP_URL ?? ''}/share/${l.token}`,
        viewCount: l.viewCount,
        expiresAt: l.expiresAt,
        allowChat: l.allowChat,
        hasPassword: !!l.passwordHash,
        createdAt: l.createdAt,
      })),
    });
  } catch (err) { next(err); }
});

shareLinksRouter.delete('/:meetingId/share-links/:linkId', async (req: AuthedRequest, res, next) => {
  try {
    const link = await prisma.shareLink.findFirst({
      where: { id: req.params.linkId, meetingId: req.params.meetingId, orgId: req.orgId! },
    });
    if (!link) return res.status(404).json({ error: 'not found' });
    await prisma.shareLink.update({ where: { id: link.id }, data: { revokedAt: new Date() } });
    res.status(204).send();
  } catch (err) { next(err); }
});

/**
 * Public route — exposed under `/api/share/:token` (no auth). Returns a
 * read-only meeting view if the token is valid + (optional) password matches.
 */
export const publicShareRouter: Router = Router();

const PasswordSchema = z.object({ password: z.string().min(1).max(100) }).optional();

publicShareRouter.get('/:token', async (req, res, next) => {
  try {
    const link = await prisma.shareLink.findUnique({ where: { token: req.params.token } });
    if (!link || link.revokedAt || (link.expiresAt && link.expiresAt < new Date())) {
      return res.status(404).json({ error: 'link expired or invalid' });
    }
    if (link.passwordHash) {
      const provided = (req.query.password as string) || (req.headers['x-share-password'] as string);
      if (!provided || !(await bcrypt.compare(provided, link.passwordHash))) {
        return res.status(401).json({ error: 'password required' });
      }
    }
    const meeting = await prisma.meeting.findUnique({
      where: { id: link.meetingId },
      include: {
        analytics: true,
        chapters: { orderBy: { index: 'asc' } },
        actionItems: true,
        keyQuestions: true,
        participants: true,
      },
    });
    if (!meeting) return res.status(404).json({ error: 'meeting not found' });

    await prisma.shareLink.update({
      where: { id: link.id },
      data: { viewCount: { increment: 1 } },
    });

    // Strip PII the share viewer should not see (raw email, etc).
    res.json({
      meeting: {
        id: meeting.id,
        title: meeting.title,
        platform: meeting.platform,
        scheduledStart: meeting.scheduledStart,
        analytics: meeting.analytics,
        chapters: meeting.chapters,
        actionItems: meeting.actionItems,
        keyQuestions: meeting.keyQuestions,
        participants: meeting.participants.map((p) => ({ displayName: p.displayName })),
      },
      allowChat: link.allowChat,
      // Fingerprint of the link for client analytics.
      fp: createHash('sha256').update(link.id).digest('hex').slice(0, 12),
    });
  } catch (err) { next(err); }
});
