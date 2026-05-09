import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../../db/prisma';
import type { AuthedRequest } from '../middleware/auth';

/**
 * Cross-resource search across meetings, action items, and comments.
 *
 * Uses Postgres `to_tsvector('english', …)` against indexed expressions so
 * we get real ranked full-text search instead of brittle ILIKE substring
 * matches. The bootstrap migration is responsible for creating the GIN
 * indexes; the queries below tolerate their absence (Postgres falls back to
 * a sequential scan, slower but correct).
 */
export const searchRouter: Router = Router();

interface MeetingHit { id: string; title: string; scheduled_start: Date | null; platform: string; rank: number; snippet: string }
interface ActionItemHit { id: string; text: string; due_date: Date | null; meeting_id: string; owner_email: string | null; rank: number }
interface CommentHit { id: string; body: string; meeting_id: string; anchor_ms: number | null; created_at: Date; rank: number }

searchRouter.get('/', async (req: AuthedRequest, res, next) => {
  try {
    const q = String(req.query.q ?? '').trim();
    if (q.length < 2) return res.json({ q, meetings: [], actionItems: [], comments: [] });
    const limit = Math.min(20, Math.max(1, Number(req.query.limit ?? 10)));
    const orgId = req.orgId!;
    const tsQuery = q;

    const [meetings, actionItems, comments] = await Promise.all([
      prisma.$queryRaw<MeetingHit[]>(Prisma.sql`
        SELECT m.id, m.title, m."scheduledStart" AS scheduled_start, m.platform::text AS platform,
               ts_rank(
                 to_tsvector('english', coalesce(m.title, '') || ' ' || coalesce(a."summaryShort", '') || ' ' || coalesce(a."summaryLong", '')),
                 websearch_to_tsquery('english', ${tsQuery})
               ) AS rank,
               ts_headline('english',
                 coalesce(a."summaryShort", m.title),
                 websearch_to_tsquery('english', ${tsQuery}),
                 'StartSel=<mark>,StopSel=</mark>,MaxWords=24,MinWords=8'
               ) AS snippet
          FROM "Meeting" m
          LEFT JOIN "MeetingAnalytics" a ON a."meetingId" = m.id
         WHERE m."orgId"::text = ${orgId}
           AND (
             to_tsvector('english', coalesce(m.title, '') || ' ' || coalesce(a."summaryShort", '') || ' ' || coalesce(a."summaryLong", ''))
             @@ websearch_to_tsquery('english', ${tsQuery})
           )
         ORDER BY rank DESC, m."scheduledStart" DESC NULLS LAST
         LIMIT ${limit}
      `),
      prisma.$queryRaw<ActionItemHit[]>(Prisma.sql`
        SELECT ai.id, ai.text, ai."dueDate" AS due_date, ai."meetingId" AS meeting_id, ai."ownerEmail" AS owner_email,
               ts_rank(to_tsvector('english', coalesce(ai.text, '')), websearch_to_tsquery('english', ${tsQuery})) AS rank
          FROM "ActionItem" ai
          JOIN "Meeting" m ON m.id = ai."meetingId"
         WHERE m."orgId"::text = ${orgId}
           AND to_tsvector('english', coalesce(ai.text, '')) @@ websearch_to_tsquery('english', ${tsQuery})
         ORDER BY rank DESC
         LIMIT ${limit}
      `),
      prisma.$queryRaw<CommentHit[]>(Prisma.sql`
        SELECT c.id, c.body, c."meetingId" AS meeting_id, c."anchorMs" AS anchor_ms, c."createdAt" AS created_at,
               ts_rank(to_tsvector('english', coalesce(c.body, '')), websearch_to_tsquery('english', ${tsQuery})) AS rank
          FROM "Comment" c
         WHERE c."orgId"::text = ${orgId}
           AND to_tsvector('english', coalesce(c.body, '')) @@ websearch_to_tsquery('english', ${tsQuery})
         ORDER BY rank DESC, c."createdAt" DESC
         LIMIT ${limit}
      `),
    ]);

    res.json({
      q,
      meetings: meetings.map((m) => ({
        id: m.id, title: m.title, scheduledStart: m.scheduled_start, platform: m.platform, rank: m.rank, snippet: m.snippet,
      })),
      actionItems: actionItems.map((a) => ({
        id: a.id, text: a.text, dueDate: a.due_date, meetingId: a.meeting_id, ownerEmail: a.owner_email, rank: a.rank,
      })),
      comments: comments.map((c) => ({
        id: c.id, body: c.body, meetingId: c.meeting_id, anchorMs: c.anchor_ms, createdAt: c.created_at, rank: c.rank,
      })),
    });
  } catch (err) {
    next(err);
  }
});
