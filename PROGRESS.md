# ThinkSync — Build Progress

This file is updated at every "continue" checkpoint. It tells you exactly what's
done, what's half-done, and what's queued next.

## Iteration 13 — DONE in this turn

- **AWS infra audit + gap-fill** (request: "are the AWS services actually created? cross-check with AWS CLI"). Local AWS CLI hangs on every invocation, including `aws --version`, so live verification was blocked. Did the work the CLI would have done:
  - Audited `@aws-sdk/client-*` imports across the backend → required services: S3, SQS, Kinesis, KMS, Cognito, SES, Bedrock, ECS, Transcribe Streaming.
  - Cross-checked against `infra/terraform/modules/*` → **two real gaps**: no KMS module (used by `services/crypto.ts`) and no SES module (used by `services/email.ts`). Both added (`modules/kms/main.tf`, `modules/ses/main.tf`), wired into `main.tf`, with new outputs `kms_key_id`/`kms_key_arn`/`ses_configuration_set`/`ses_sender_identity` and new vars `ses_domain`/`ses_from_email`. KMS module enables key rotation + creates a stable `alias/thinksync-<env>-envelope`. SES module creates a v2 configuration set with `TLS=REQUIRE`, reputation metrics, and a CloudWatch event destination.
  - Shipped `infra/scripts/aws-verify.ps1` — idempotent audit script that probes S3 buckets, SQS queues, Kinesis stream, KMS alias, Cognito user pool, SES configuration set, Bedrock access, CloudWatch log groups, and the ECS cluster. Exits non-zero on missing resources. With `-Create`, provisions the safe ones (S3 with SSE/versioning/public-access-block, SQS, Kinesis on-demand, KMS+alias+rotation, Cognito pool with strong password policy, SES config set + identity, log groups with 30-day retention). Heavy resources (RDS/DocDB/ElastiCache/ECS/CloudFront) deliberately left to Terraform to avoid state drift.
- **Plan-aware quota service** (`services/quota.ts`) — real per-month enforcement for `meetingsPerMonth`, `agentRunsPerMonth`, `seats`, plus `getQuotaSummary` for the UI. `assertCanCreateMeeting` is now wired into `POST /api/meetings` (returns HTTP 402 with `{code, limit, current}` when exceeded). `GET /api/billing/usage` exposes the summary. ENTERPRISE plan honors `Organization.seatLimit` override.
- **Search service rewritten with real Postgres FTS** (`api/routes/search.ts`) — replaces brittle ILIKE substring matching with `to_tsvector('english', …) @@ websearch_to_tsquery(…)` against meetings (joined with `MeetingAnalytics` summaries), action items, and comments. Uses `ts_rank` for ordering and `ts_headline` to return marked snippets. Bootstrap migration `prisma/sql/search_indexes.sql` creates GIN indexes on the four expressions plus a `pg_trgm` GIN index for fuzzy title autocomplete.

## Iteration 12 — DONE in this turn

- **Real-time WebSocket layer rewritten** (`websocket/handlers.ts`)
  - **Bug fix**: previous handler attached an unbounded `sub.on('message', …)` listener on each `subscribe:meeting` call, leaking memory and double-emitting. Replaced with one dedicated per-socket `IORedis` subscriber and a single dispatcher.
  - **Bug fix**: backend was listening for `subscribe:meeting` while the live UI emitted `meeting:subscribe`/`meeting:unsubscribe` — now matches the contract used by `app/(dashboard)/meetings/[meetingId]/live/page.tsx`.
  - **Authorization**: `assertMeetingAccess` enforces `meeting.orgId === socket.orgId` on every subscribe; sockets cannot tail other tenants' transcripts even by guessing IDs. Acks the subscribe call so the UI can show errors.
  - Channel→event mapping: `meeting:<id>:transcript`→`transcript:chunk`, `…:scores`→`analytics:tick`, `…:coaching`→`coaching:nudge`, `…:suggestions`→`agent:suggestion`. Per-socket subscriptions are torn down on `disconnect`.
- **Real-time analytics ticker** (`services/realtime-analytics.ts`) — psubscribes to `meeting:*:transcript`, maintains a 60-second rolling window per meeting, and every 5 s publishes:
  - `read` (speaker-balance score, Gini-style),
  - `engagement` (WPM normalised + multi-speaker bonus),
  - `sentiment` (lexicon-based positive/negative ratio),
  - plus `coaching:nudge` events when ≥20s of silence or a single speaker exceeds 75% of the last minute.
  Started from `workers/index.ts`. Backed by a unit-tested scorer (`backend/tests/realtime-analytics.test.ts`, 8 cases covering empty windows, sentiment polarity, monologue detection, multi-speaker engagement bonus).

## Iteration 11 — DONE in this turn

- **`@thinksync/sdk` package** (`sdk/`) — official TypeScript/JS client for the v1 API. Zero runtime deps, browser-safe (webhook verification lazy-imports `node:crypto`). Resources: `meetings.list/get/iter`, `actionItems.list/update`, `agents.run/getRun/waitForRun`. `ThinkSyncError` typed errors. Workspace-wired in root `package.json`.
- **Real envelope encryption for at-rest secrets** (`services/crypto.ts`)
  - **AWS KMS** path when `KMS_KEY_ID` is set: `GenerateDataKey` per record, AES-256-GCM with the per-record DEK, KMS-wrapped DEK stored alongside ciphertext.
  - **Local AES-256-GCM** when `DATA_ENCRYPTION_KEY` (32 bytes hex/b64) is set, for self-host / dev. Same wire format as KMS.
  - Wire format `v0:` (local) / `v1:` (KMS-wrapped). Backward-compat: legacy plaintext rows pass through and re-encrypt on next refresh.
  - Wired into `oauth.ts` (encrypt access/refresh tokens at write, decrypt on read), `services/slack.ts` (decrypt webhook URL when stored in token column).
- **Real OAuth refresh** (`services/oauth.ts::getValidAccessToken`)
  - Pulls integration row, refreshes via the provider's `refresh_token` grant when within 60s of expiry, persists encrypted new token + expiresAt. Added `microsoft` (Graph) and `google` (Calendar) providers to the PROVIDERS table.
  - `outlook-calendar.ts` now calls `getValidAccessToken(orgId, 'MICROSOFT_365')` instead of reading the encrypted column verbatim.
- **Agent runner: real fallback** (`workers/agent-runner.ts`) — removed the `noop` success branch. Two execution paths: SQS push (production) or **direct HTTP POST** to the FastAPI `/agents/run` endpoint when `AGENTS_SERVICE_URL` is set (docker-compose dev). If neither is configured, the run is marked `FAILED` with a clear `errorMessage` — no silent fake success.
- **Email digest worker** (`workers/email-digest.ts`)
  - Real BullMQ-scheduled `daily` (weekday 13:00 UTC) and `weekly` (Mon 13:00 UTC) jobs added in `workers/index.ts`.
  - Aggregates per-user open action items + recent meetings, renders branded HTML, sends via SES through `services/email.ts`. Skips empty daily digests; always sends weekly summaries.
- **Real org invites** (`api/routes/settings.ts::POST /org/invite`) — replaced the audit-log-only stub with a real `Invite` model (token, expiresAt, upsert by `(orgId,email)`), branded SES invite email, and audit entry. Token is base64url, 14-day expiry, Prisma schema updated.
- **Audit log endpoint + UI** — `GET /api/settings/audit` (paginated, batch-resolved actor names) backs the new `app/(dashboard)/settings/audit/page.tsx` viewer with search, actor filter, CSV export.
- **Slack notifier** (`services/slack.ts`) — Block Kit summary cards posted to the org's Slack incoming-webhook URL, real HTTP POST to Slack, configurable from `Integration.metadata.incomingWebhookUrl` or the encrypted token column. Tested for header truncation, action-item overflow, and theme-block omission.
- **Outlook calendar poller** — wired into `workers/index.ts` only when `MICROSOFT_CLIENT_ID/SECRET` are configured.

## Iteration 10 — DONE in this turn

- **Agent-run lifecycle endpoints** (`api/routes/agents.ts` extended)
  - `GET /api/agents/runs/:id` — single run scoped to org, with meeting include.
  - `POST /api/agents/runs/:id/cancel` — status-whitelist guarded (only `QUEUED/RUNNING/AWAITING_HUMAN`); 409 `not_cancellable` otherwise. Marks `CANCELLED`, sets `finishedAt` and `errorMessage='cancelled by user'`.
  - `POST /api/agents/runs/:id/retry` — clones the original row (orgId/meetingId/agentSlug/input) with `trigger='retry:<originalId>'` for audit trail, then re-enqueues via `enqueueAgentRun`.
- **Public REST API v1** (`api/routes/v1.ts`, mounted at `/v1`)
  - `requireApiKey` middleware (`api/middleware/api-key.ts`) — Bearer `tsk_…` tokens, bcrypt-compared against non-revoked rows, populates `req.{userId,orgId,apiKeyId,scopes}` and updates `lastUsedAt` best-effort. `X-Org-Id` header overrides default org.
  - `requireScope(scope)` per-route gate (`org:read`, `org:write`).
  - Endpoints: `GET /v1/me`, `GET /v1/meetings`, `GET /v1/meetings/:id`, `GET /v1/action-items`, `PATCH /v1/action-items/:id`, `POST /v1/agents/:slug/run`, `GET /v1/agent-runs/:id`, `GET /v1/webhooks/deliveries`. Cursor pagination on meetings list.
- **Outlook calendar adapter** (`services/outlook-calendar.ts`)
  - Pulls `/me/calendarView` over Microsoft Graph for the next 24h, detects Teams/Zoom/Meet URLs from `onlineMeeting.joinUrl` or body preview regex, idempotently creates `Meeting` rows keyed on `externalMeetingId`, and dispatches a bot.
  - `startOutlookCalendarSync` poller iterates active `MICROSOFT_365` integrations every 5 minutes.
- **Frontend agent-run detail page** (`app/(dashboard)/agents/runs/[runId]/page.tsx`)
  - Status pill, agent slug + meeting deep-link, 4-stat grid (duration / tokens / cost / started), error banner when `errorMessage`, Output/Input tabs with collapsible JSON pretty-print.
  - Cancel button when state is cancellable; Retry button on terminal failure/cancel that navigates to the new run.
  - 4-second poll while non-terminal so users see status flip without refresh.
- **Tests**
  - `backend/tests/platform-detection.test.ts` — Zoom/Meet/Teams URL regex coverage including negative cases and case-insensitivity.

## Iteration 9 — DONE in this turn

- **Two more specialized agent graphs** (`agents/src/thinksync_agents/specialized_graphs.py`)
  - `build_rfp_responder_graph` — three-pass refinement: draft (with cited KB snippets) → cite-check (audits unsupported claims) → tighten (rewrite removing flagged claims). Wired to slug `rfp-responder`.
  - `build_battlecard_graph` — extract competitor mentions from a transcript, then render structured cards (`positioning / win_reasons[3] / lose_reasons[2] / talk_track[≤25w]`) with explicit "be honest about losing scenarios" prompt. Wired to `competitor-battlecard`.
- **Backend security & notification preferences** (`api/routes/settings.ts` extended again)
  - `GET/PUT /api/settings/security` — SAML SSO toggle, IdP metadata URL, SCIM enable, IP allow-list (max 64 CIDRs), enforce-SSO toggle, audit retention (30–2555 days), session timeout (15min–30d). Persists under `org.settings.security` and writes audit log entries on every update.
  - `POST /api/settings/security/scim/rotate` — generates a fresh `scim_…` bearer, stores bcrypt hash only, returns plaintext once.
  - `GET/PUT /api/settings/notifications` — per-user channel × event matrix + digest cadence stored under `user.preferences.notifications`.
  - **Schema** — added `Organization.settings Json` and `User.preferences Json` (both default `{}`).
- **Frontend pages**
  - `app/(dashboard)/inbox/page.tsx` — animated notification inbox with all/unread filter, optimistic mark-read, kind-coloured badges, mark-all-read.
  - `app/(dashboard)/settings/security/page.tsx` — full security panel: SAML, SCIM token rotation with confirm-before-rotate, IP allow-list textarea, sessions/retention controls, compliance badges (SOC 2 / GDPR / HIPAA-ready).
  - `app/(dashboard)/developers/page.tsx` — public-API quickstart with cURL/Node/Python/Webhook tabs (copy-to-clipboard), endpoint table colour-coded by HTTP method, and signed-webhook event reference.
- **Tests**
  - `agents/tests/test_registry_completeness.py` — pins ≥60 agents, unique kebab-case slugs, every `SPECIAL_GRAPHS` slug actually exists in `REGISTRY`, and `get_graph` returns a runnable for sampled slugs.

## Iteration 8 — DONE in this turn

- **Backend webhooks + API keys admin** (`api/routes/settings.ts` extended)
  - `GET/POST/PATCH/DELETE /api/settings/webhooks` — list, create (returns one-time signing secret), toggle, delete.
  - `GET /api/settings/webhooks/:id/deliveries` — last 100 deliveries, full status grid.
  - `POST /api/settings/webhooks/deliveries/:id/replay` — resets attempt + nextRetryAt for the dispatcher loop.
  - `GET/POST/DELETE /api/settings/api-keys` — bcrypt-hashed personal access tokens (`tsk_…`), prefix-only listing, soft-revoke.
- **Backend action items** (`api/routes/action-items.ts`, mounted at `/api/action-items`)
  - `GET /` with filters `all|open|mine|overdue` + free-text query, joins `meeting` for title context.
  - `PATCH /:id` accepts `{completed}` shortcut or explicit `status` enum, scoped to org via `meeting.orgId`.
  - Derived `priority` (`URGENT`/`HIGH`/`MEDIUM`/`LOW`) computed from due-date proximity since the schema doesn't store one.
- **Frontend pages**
  - `app/(dashboard)/action-items/page.tsx` — global commitments inbox: filter pills, search, animated checkbox toggle (optimistic), priority badges, overdue badge, deep links into the source meeting (`/meetings/:id#action-:id`) and external trackers.
  - `app/(dashboard)/reports/page.tsx` — searchable recap list with high-signal badge, per-row Markdown export button.
  - `app/(dashboard)/settings/webhooks/page.tsx` — full hook lifecycle: create modal with event checkbox grid, one-time secret reveal banner, deliveries dialog with replay button per failed attempt.
  - `app/(dashboard)/settings/api-keys/page.tsx` — token issuance with one-time copy banner + revoke confirmation.
  - `app/(dashboard)/settings/page.tsx` — settings landing tile grid (Notifications / Workspace / API keys / Webhooks / Security & SSO / Locale).
- **Tests**
  - `backend/tests/webhook-dispatch.test.ts` — covers `verifySignature` correctness, tampered-body rejection, wrong-secret rejection, malformed header handling, length-mismatch safety.
  - `backend/tests/retry-schedule.test.ts` — pins the `[60, 300, 900, 3600, 14400, 86400]` schedule, monotonicity, exhaustion behaviour.
  - `agents/tests/test_specialized_graphs.py` — asserts `SPECIAL_GRAPHS` covers all expected slugs, every builder returns a compiled LangGraph, and `get_graph` dispatches correctly.

## Iteration 7 — DONE in this turn

- **Specialized agent graphs** — `agents/src/thinksync_agents/specialized_graphs.py` introduces multi-step LangGraph builders that replace the generic `plan→reason→act→verify` flow for high-value agents:
  - `build_deal_coach_graph` — score→critique→finalize. The critique pass plays devil's advocate against the first MEDDIC scorecard, applies score adjustments and replaces generic drills. Used by `deal-stage-advancer` and `sales-call-coach`.
  - `build_hiring_loop_graph` — fans into four parallel rubrics (technical, communication, culture, ownership) with an explicit anti-inflation system prompt, then merges with weighted average → `STRONG_HIRE` / `HIRE` / `LEAN_HIRE` / `NO_HIRE`.
  - `build_standup_graph` — extract→diff→render. Diffs today's commitments against `prior.commitments` to surface rollovers, then renders a Slack-flavored digest with blockers / rollovers / wins sections.
  - `build_postmortem_graph` — root + 4 chained "why" nodes (max depth 5) + actions. Used by `incident-postmortem` and `lost-deal-postmortem`. Anonymises individuals (uses roles).
  - `graphs.get_graph` now consults `SPECIAL_GRAPHS` first and falls through to the generic builder for the rest of the catalog.
- **Webhook delivery service**
  - Schema — added `WebhookDelivery` model with `(webhookId, createdAt desc)` and `(nextRetryAt)` indexes.
  - `services/webhook-dispatch.ts` — HMAC-SHA256 signed dispatcher with exponential backoff (`60s, 5m, 15m, 1h, 4h, 24h`), per-attempt persistence of status code + response body (truncated to 4KB), and `verifySignature` helper for inbound integration webhooks. Long-poll loop wired into `workers/index.ts.startWorkers()`.
- **Frontend**
  - `app/(dashboard)/meetings/[meetingId]/page.tsx` — full meeting recap page. Tabs (Summary / Action items / Chapters / Questions), discussion sidebar (cursor-pinned comments + textarea), participants card, Markdown export button, and a Share dialog that POSTs to `/api/meetings/:id/share-links` with optional bcrypt password + expiry + viewer-comments toggle, then auto-copies the URL.
  - `app/(dashboard)/integrations/page.tsx` — rewritten with category filter pills, connection state, OAuth-start handoff, disconnect-with-confirmation, framer-motion staggered card entrance.

## Iteration 6 — DONE in this turn

- **Bot hardening**
  - `bot/src/core/web-audio-capture.ts` — extracted the WebAudio interception used by Google Meet into a shared module that monkey-patches `HTMLMediaElement.srcObject` so it catches Teams/Zoom dynamic stream swaps too. Plus a generic `watchForMeetingEnd` poller.
  - `bot/src/core/ffmpeg-resample.ts` — out-of-process ffmpeg resampler (s16le mono, configurable Hz). Used as a fallback for Zoom WebRTC builds that emit 48kHz.
  - `bot/src/zoom/adapter.ts` — rewritten with cookie/consent click-throughs, computer-audio prompt, proper leave selectors, and audio capture wired through the shared module.
  - `bot/src/teams/adapter.ts` — rewritten with mic/camera mute selectors, "Use the web app instead" handling, leave-detection regex covering 4 phrasings, and audio capture.
- **Backend new routes**
  - `comments.ts` — threaded comments anchored optionally to a transcript timestamp; resolve / unresolve, edit-own-only, delete-own-only.
  - `share-links.ts` — per-meeting public share links with optional bcrypt password, optional expiry, viewCount tracking, and revoke endpoint. Plus a public unauthenticated `/api/share/:token` route that returns a sanitized read-only meeting view.
  - `search.ts` — cross-resource ILIKE search (meetings, action items, comments).
  - `exports.ts` — Markdown + JSON exports rendered server-side; PDF/DOCX deferred to async S3 worker.
  - Schema — added `Comment` + `ShareLink` Prisma models with org/meeting indexes.
- **Frontend dashboard**
  - `command-palette.tsx` — ⌘K palette wired to `/api/search` with debounced query, three result groups, and keyboard navigation via cmdk.
  - Dashboard `layout.tsx` — sticky header with the search-trigger pill + `NotificationsBell`; mounts `<CommandPalette />` once at the layout root.
  - `app/(dashboard)/agents/runs/page.tsx` — live-polling agent runs feed with status icons, filter pills (All / Active / Failures), framer-motion list, and click-through to the originating meeting.
  - `app/share/[token]/page.tsx` — public share page (password-gated when needed) rendering summary / chapters / action items / key questions with the gradient-mesh background.
- **Landing**
  - `testimonials-section.tsx` — three glass-strong testimonial cards with scroll-driven tilt + a CTA to `/signup`.

## Iteration 5 — DONE in this turn

- **Frontend UI primitives (round 2)** — `accordion`, `checkbox`, `slider`, `alert` (cva variants: default / destructive / success / warning), `textarea`, `toaster` (Sonner wrapper), `alert-dialog`. The full shadcn-style primitive kit is now complete (23 components).
- **Notifications stack**
  - Prisma — added `NotificationPreference` model + scoped `Notification` to `orgId` with a fast `(orgId, userId, createdAt desc)` index and a `(userId, readAt)` partial-style index.
  - `backend/src/api/routes/notifications.ts` — list (cursor-paginated, `unreadOnly` filter), unread count, mark-read by id, mark-all-read, GET/PUT preferences.
  - `frontend/components/notifications-bell.tsx` — Popover bell with live unread badge, 30s poll, framer-motion list, click-to-mark-read, and "Mark all" action.
  - `frontend/app/(dashboard)/settings/notifications/page.tsx` — full Email + In-app preferences page wired to PUT with optimistic updates and toast feedback.
- **Internal service-to-service channel**
  - `backend/src/api/routes/internal.ts` — POST `/internal/email` guarded by `X-Internal-Secret`, with strict zod validation (≤50 recipients, ≤200KB HTML). Used by the Python `_email_adapter` so agents can fan out through the same SES templates the rest of the product uses.
- **Agent results pipeline**
  - `backend/src/workers/agent-results.ts` — SQS long-poll consumer for `SQS_AGENT_RESULTS_QUEUE_URL`. Updates `AgentRun` (status / output / error / finishedAt), bulk-inserts traces to DocumentDB, and publishes `org:{orgId}:agent-runs` events on Redis so connected dashboards refresh in real time. Wired into `workers/index.ts` `startWorkers()`.
- **Python agents service — concrete adapters**
  - `tools.py` rewritten to expose 18+ async clients across PM (JIRA, Linear, Asana, ClickUp, Monday GraphQL, Trello), CRM (Salesforce, HubSpot), Engineering (GitHub, GitLab), Communications (Slack, Teams adaptive cards, Email via internal endpoint), Knowledge (Notion w/ markdown→blocks helper, Confluence), Support (Zendesk, Freshdesk, Intercom).
  - `graphs.py` `ADAPTERS` table expanded to 23 wired slugs covering every category above. Each adapter parses the LLM JSON output, looks up the org's stored OAuth token / config, and falls back to a `*_dryrun` payload when the integration isn't connected — so demos and tests never explode.
- **Landing polish**
  - `components/landing/product-timeline-section.tsx` — scroll-driven 7-step "How it works" section with an animated gradient line that fills as you scroll past it (Framer Motion `useScroll` + `useTransform`).
  - `components/landing/hero-mesh.tsx` — cheap canvas mesh-gradient (4 animated radial blobs, ~60fps, respects `prefers-reduced-motion`) for the hero background.

## Iteration 4 — DONE

- **Frontend UI primitives** — added shadcn/ui-style wrappers around the already-installed Radix deps:
  `dialog`, `dropdown-menu`, `tabs`, `tooltip`, `switch`, `label`, `select`, `separator`, `progress`, `skeleton`, `scroll-area`, `avatar`, `popover`, `command` (cmdk), `sheet` (vaul), `table`. Every primitive picks up Tailwind tokens (`bg-popover`, `text-popover-foreground`, `bg-thinksync-violet`, …) so they share the rest of the design system.
- **New auth pages**
  - `app/(auth)/signup/page.tsx` — two-step signup → Cognito confirmation with resend.
  - `app/(auth)/forgot-password/page.tsx` — request code → set new password.
- **New dashboard pages**
  - `app/(dashboard)/billing/page.tsx` — plan selector, Stripe Checkout/Portal handoff, full invoice table.
  - `app/(dashboard)/members/page.tsx` — workspace member list with avatar, role badge, invite-by-email dialog wired to `/api/settings/org/invite`.
  - Sidebar nav now exposes `Members` and `Billing` entries (with `CreditCard` and `Users` icons).
- **Frontend Dockerfile** — multi-stage build that copies the npm workspace, builds `@thinksync/shared`, builds Next.js in standalone mode, and runs as a non-root `nextjs` user.
- **Backend services**
  - `services/transcribe-client.ts` — Kinesis ↔ Transcribe Streaming bridge that persists finalized utterances to DocumentDB and pushes partials to Redis pub/sub for the websocket layer.
  - `services/email.ts` — SES wrapper with branded `recap`, `invite`, and `followup` HTML templates.
- **CI** — `.github/workflows/ci.yml` runs lint + typecheck + build for the Node workspaces, ruff + pytest for `agents`, and `terraform fmt -check` + `terraform validate` for the infra stack.
- **Docs** — `docs/architecture.md` (Mermaid system diagram + request flows), `docs/security.md` (OWASP Top 10 mapping + tenant isolation guarantees), `docs/runbook.md` (deploy, replay-DLQ, restore-from-backup, etc.), `docs/onboarding.md`, `docs/agents.md` (catalog overview + lifecycle).

## Iteration 3 — DONE

- **`agents/` Python LangGraph service**
  - `pyproject.toml`, `Dockerfile`, FastAPI app at `agents/src/thinksync_agents/main.py`
  - `registry.py` — 60+ `AgentSpec`s mirroring `shared/src/constants/agents.ts`
  - `graph_factory.py` — generic plan→reason→act→verify→finalize LangGraph
  - `graphs.py` — per-slug system prompts + concrete output adapters for JIRA, Slack, GitHub, Notion (passthrough adapter for the rest, ready to be specialised)
  - `tools.py` — async integration tool clients for JIRA / Linear / Slack / GitHub / Notion
  - `llm.py` — Bedrock Claude 3.5 Sonnet / Haiku via `langchain-aws`
  - `config.py` — `pydantic-settings` config from `.env`
  - SQS consumer wired up in `main.startup` reading from `THINKSYNC_AGENT_QUEUE_URL`
  - `tests/test_registry.py`

- **`infra/terraform/` — full AWS stack**
  - Root `main.tf`, `variables.tf`, `outputs.tf` with S3+DynamoDB remote state backend
  - Modules: `vpc` (3-AZ public/private + NAT + app SG), `s3` (5 buckets, lifecycle, KMS), `kinesis` (audio + events streams, KMS), `sqs` (bot, agent, agent-results, analytics + DLQs), `secrets_manager` (22 integration secrets + 6 third-party), `cognito` (user pool + hosted domain + web client), `rds` (Postgres 16, encrypted, secret-stored connection), `documentdb` (TLS, secret-stored URI), `elasticache` (Redis 7 in-transit + at-rest encrypted), `transcribe` (custom vocabulary), `bedrock` (canonical model ids), `ecs` (cluster + ALBs + IAM task role with full action policy + log groups), `cloudfront` (frontend + api distributions), `lambda` (placeholder for post-recording processing)

- **`infra/scripts/`**
  - `bootstrap.ps1` — creates state bucket + lock table → `terraform init && apply` → calls write-env
  - `write-env.ps1` — reads `terraform output -json`, fetches RDS/DocumentDB credentials from Secrets Manager, merges them into `backend/.env`, `bot/.env`, `agents/.env`, `frontend/.env.local` (NEXT_PUBLIC_-only subset for the frontend)

- **`ENV_SETUP.md`** — exhaustive third-party setup walkthrough (Stripe, JIRA, Linear, Slack, MS365, Google Workspace, Zoom, GitHub, GitLab, Notion, Confluence, Salesforce, HubSpot, Asana, ClickUp, Monday, Trello, Zendesk, Intercom, Freshdesk, OpenAI/Anthropic fallbacks, Sentry, PostHog, Resend) with verification commands.

## Cumulative state of the repo

| Area | Status |
| --- | --- |
| `prompt.txt` master spec | done |
| Root monorepo (`package.json`, tsconfig, docker-compose, `.env.example`, README) | done |
| `shared/` types + 60+ agent registry + scoring + topics | done |
| `backend/` Express + Prisma schema (22 models) + routes/services/workers/websocket | scaffolded — handlers are stubs needing real Prisma queries, Bedrock streaming, OAuth flows, Stripe webhooks |
| `frontend/` Next.js 14 landing + auth/login + dashboard (meetings list/live/report, agents, integrations, analytics, settings) | scaffolded with Framer Motion + Lenis; needs signup/forgot/billing pages and more UI primitives |
| `bot/` Playwright SQS consumer + 3 platform adapters (Google Meet, Teams, Zoom) | scaffolded; selectors per platform need to be hardened |
| `agents/` Python LangGraph service (60+ agents) | done in this iteration |
| `infra/terraform/` (VPC, RDS, DocDB, Redis, S3, SQS, Kinesis, Cognito, Bedrock, ECS, CloudFront, Lambda, SecretsMgr) | done in this iteration |
| `infra/scripts/` (bootstrap.ps1, write-env.ps1) | done in this iteration |
| `ENV_SETUP.md` | done in this iteration |

## Next iteration — type "continue" to start

1. **Frontend polish:**
   - Pinned scroll-timeline + parallax callouts on the landing page.
   - Replace placeholder gradients with real product screenshots / canvas-based mockups.
   - Live meeting page: agent-suggestion cards animating in from Socket.io events; transcript autoscroll with snap-to-bottom.
   - Report page: chapters scrubber, transcript search, recharts mini-graphs in highlights.
   - Add `form` (react-hook-form + zod), `calendar`, `date-picker`, `combobox`, `alert-dialog`, `toaster` Sonner mount, `accordion`, `slider`, `checkbox` UI primitives.

2. **Backend deepening:**
   - Wire `services/transcribe-client.ts` into the websocket flow on bot-joined event.
   - Add a `notifications` router + worker that sends recap/follow-up emails via `services/email.ts` after analytics finalize.
   - `services/oauth.ts` — finish refresh-token rotation worker.
   - Add an `agent-results` SQS consumer worker that updates `AgentRun.output` and DocumentDB traces.
   - Add a `pii-redactor` middleware that runs on agent inputs flagged by Comprehend.

3. **Bot hardening:**
   - Real selectors per platform with retry+screenshot-on-failure to S3.
   - PCM 16kHz mono resampling pipeline (`ffmpeg-static`) before Kinesis put.
   - Reconnect logic + meeting-ended detection per platform.

4. **Agent deepening:**
   - Concrete adapters for the remaining 50+ agents.
   - Tool clients for Salesforce, HubSpot, Asana, ClickUp, Monday, Trello, Zendesk, Intercom, Freshdesk, GitLab.
   - LangGraph subgraphs with conditional edges per category.

5. **Quality:**
   - vitest unit tests for `frontend/lib/*`.
   - jest tests for `backend/src/api/routes/*` with supertest.
   - Playwright e2e for the auth + dashboard happy path.
   - `infra/scripts/destroy.ps1` for tearing dev environments down.
