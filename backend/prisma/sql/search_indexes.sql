-- Real-time full-text search GIN indexes used by /api/search.
-- Apply with `psql $DATABASE_URL -f prisma/sql/search_indexes.sql` after the
-- regular Prisma schema has been pushed/migrated. Safe to re-run.

CREATE INDEX IF NOT EXISTS meeting_fts_idx
  ON "Meeting"
  USING GIN (to_tsvector('english', coalesce(title, '')));

CREATE INDEX IF NOT EXISTS meeting_analytics_fts_idx
  ON "MeetingAnalytics"
  USING GIN (to_tsvector('english', coalesce("summaryShort", '') || ' ' || coalesce("summaryLong", '')));

CREATE INDEX IF NOT EXISTS action_item_fts_idx
  ON "ActionItem"
  USING GIN (to_tsvector('english', coalesce(text, '')));

CREATE INDEX IF NOT EXISTS comment_fts_idx
  ON "Comment"
  USING GIN (to_tsvector('english', coalesce(body, '')));

-- Trigram index for fuzzy fallback / autocomplete on meeting titles.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS meeting_title_trgm_idx
  ON "Meeting"
  USING GIN (title gin_trgm_ops);
