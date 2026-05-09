import { Router } from 'express';
import { prisma } from '../../db/prisma';
import { TranscriptChunk } from '../../db/mongo';
import { presignDownload } from '../../services/s3';
import type { AuthedRequest } from '../middleware/auth';

export const reportsRouter: Router = Router();

reportsRouter.get('/:meetingId', async (req: AuthedRequest, res, next) => {
  try {
    const meeting = await prisma.meeting.findFirst({
      where: { id: req.params.meetingId, orgId: req.orgId! },
      include: {
        analytics: true,
        chapters: { orderBy: { index: 'asc' } },
        highlights: { orderBy: { startMs: 'asc' } },
        actionItems: true,
        keyQuestions: true,
        standings: true,
        timeSeries: { orderBy: { tMs: 'asc' } },
        participants: true,
      },
    });
    if (!meeting) return res.status(404).json({ error: 'not_found' });
    res.json(meeting);
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/:meetingId/transcript', async (req: AuthedRequest, res, next) => {
  try {
    const chunks = await TranscriptChunk.find({ meetingId: req.params.meetingId })
      .sort({ startMs: 1 })
      .lean();
    res.json({ items: chunks });
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/:meetingId/recording-url', async (req: AuthedRequest, res, next) => {
  try {
    const m = await prisma.meeting.findFirst({
      where: { id: req.params.meetingId, orgId: req.orgId! },
      select: { recordingS3Key: true },
    });
    if (!m?.recordingS3Key) return res.status(404).json({ error: 'no_recording' });
    const url = await presignDownload(m.recordingS3Key, 3600);
    res.json({ url, expiresIn: 3600 });
  } catch (err) {
    next(err);
  }
});

reportsRouter.post('/:meetingId/highlights/:id/accept', async (req: AuthedRequest, res, next) => {
  try {
    const updated = await prisma.highlight.updateMany({
      where: { id: req.params.id, meeting: { orgId: req.orgId! } },
      data: { acceptedAt: new Date(), rejectedAt: null },
    });
    res.json({ updated: updated.count });
  } catch (err) {
    next(err);
  }
});

reportsRouter.post('/:meetingId/highlights/:id/reject', async (req: AuthedRequest, res, next) => {
  try {
    const updated = await prisma.highlight.updateMany({
      where: { id: req.params.id, meeting: { orgId: req.orgId! } },
      data: { rejectedAt: new Date(), acceptedAt: null },
    });
    res.json({ updated: updated.count });
  } catch (err) {
    next(err);
  }
});
