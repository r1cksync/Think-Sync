import { Router } from 'express';
import { prisma } from '../../db/prisma';
import type { AuthedRequest } from '../middleware/auth';

export const analyticsRouter: Router = Router();

analyticsRouter.get('/overview', async (req: AuthedRequest, res, next) => {
  try {
    const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);
    const [meetings, runs, completed] = await Promise.all([
      prisma.meeting.count({ where: { orgId: req.orgId!, scheduledStart: { gte: since } } }),
      prisma.agentRun.count({ where: { orgId: req.orgId!, startedAt: { gte: since } } }),
      prisma.meeting.findMany({
        where: { orgId: req.orgId!, status: 'COMPLETED', actualEnd: { gte: since } },
        include: { analytics: true },
      }),
    ]);
    const avgRead =
      completed.reduce((s, m) => s + (m.analytics?.readScore ?? 0), 0) /
      Math.max(1, completed.length);
    const avgEngagement =
      completed.reduce((s, m) => s + (m.analytics?.engagement ?? 0), 0) /
      Math.max(1, completed.length);
    res.json({
      meetingCount: meetings,
      agentRunCount: runs,
      avgReadScore: Math.round(avgRead),
      avgEngagement: Math.round(avgEngagement),
    });
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/talk-time', async (req: AuthedRequest, res, next) => {
  try {
    const rows = await prisma.$queryRaw<Array<{ name: string; seconds: number }>>`
      SELECT p."displayName" as name, SUM(p."talkSeconds")::int as seconds
      FROM "Participant" p
      JOIN "Meeting" m ON m.id = p."meetingId"
      WHERE m."orgId"::text = ${req.orgId!}
        AND m."actualEnd" > NOW() - INTERVAL '30 days'
      GROUP BY p."displayName"
      ORDER BY seconds DESC
      LIMIT 50;
    `;
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/sentiment-trend', async (req: AuthedRequest, res, next) => {
  try {
    const rows = await prisma.$queryRaw<Array<{ day: string; sentiment: number }>>`
      SELECT date_trunc('day', m."actualEnd")::date::text as day,
             AVG(a."sentiment")::int as sentiment
      FROM "MeetingAnalytics" a
      JOIN "Meeting" m ON m.id = a."meetingId"
      WHERE m."orgId"::text = ${req.orgId!}
        AND m."actualEnd" > NOW() - INTERVAL '90 days'
      GROUP BY day ORDER BY day ASC;
    `;
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});
