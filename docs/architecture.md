# ThinkSync Architecture

## High-level

```mermaid
flowchart LR
  subgraph Browser["Browser (Next.js 14)"]
    UI[App Router UI<br/>Framer Motion + Lenis]
  end

  subgraph Edge
    CF[CloudFront]
    ALB[ALB]
  end

  subgraph Compute["ECS Fargate"]
    FE[frontend (Next.js)]
    API[backend (Express + Socket.io)]
    BOT[bot (Playwright)]
    AGENTS[agents (FastAPI + LangGraph)]
  end

  subgraph Data
    PG[(RDS Postgres<br/>Prisma)]
    DOC[(DocumentDB<br/>transcripts + traces)]
    REDIS[(ElastiCache Redis<br/>queues + pubsub)]
    S3[(S3 buckets<br/>recordings, exports, traces)]
  end

  subgraph Streams
    KIN[Kinesis<br/>audio + events]
    SQS[SQS<br/>bot, agent, analytics]
  end

  subgraph AI
    BR[Bedrock<br/>Claude 3.5, Titan Embed]
    TR[Transcribe Streaming]
    CMP[Comprehend]
  end

  subgraph IDP
    COG[Cognito User Pool]
  end

  UI --> CF --> ALB
  ALB --> FE
  ALB --> API
  API --> PG
  API --> DOC
  API --> REDIS
  API --> S3
  API --> SQS
  API --> COG
  API --> BR

  BOT --> KIN
  BOT --> S3
  KIN --> API
  API --> TR
  TR --> DOC
  API --> CMP

  SQS --> AGENTS
  AGENTS --> BR
  AGENTS --> S3
  AGENTS --> DOC

  UI -. Socket.io .- API
```

## Request flows

### 1. Live meeting transcription

1. User schedules a meeting via the UI; backend writes a `Meeting` row and publishes a job to the **bot queue** (`SQS bot`).
2. The `bot` service (Playwright headless Chromium) picks up the job, joins the meeting via the platform-specific adapter (Google Meet / Teams / Zoom), captures `getDisplayMedia` audio, resamples to 16kHz mono PCM, and `PutRecord`s 1-second chunks into **Kinesis** with `PartitionKey = meetingId`.
3. `backend/src/services/transcribe-client.ts` reads the same Kinesis shard, opens a **Transcribe Streaming** session, and as utterances finalize: persists them to `transcript_chunks` (DocumentDB) and publishes them to `meeting:<id>:transcript` on **Redis pub/sub**.
4. `backend/src/websocket/handlers.ts` subscribes the connected browser socket to that channel; the live meeting page re-renders in <500 ms.
5. Periodically the backend asks Bedrock (Claude 3 Haiku) for live coaching cards and pushes them to `meeting:<id>:coaching`.

### 2. End-of-meeting analytics

1. Bot detects meeting ended, sends `meeting.ended` to backend.
2. Backend enqueues `analytics.finalize` on BullMQ (Redis-backed).
3. `workers/analytics-finalizer.ts` reads the full transcript, prompts Bedrock Claude 3.5 Sonnet for `chapters / highlights / actionItems / keyQuestions / summary`, computes per-participant standings + scores, persists the analytics, then enqueues one `agent-runs` job per **enabled** agent in the org.

### 3. Agent execution

1. The Node `agent-runner` worker reads `agent-runs` (BullMQ), marks the run `RUNNING`, and forwards a normalized payload to **SQS agent queue**.
2. The Python `agents` service (FastAPI + LangGraph) consumes from SQS, looks up the agent by slug, runs the `plan → reason → act → verify → finalize` graph against Bedrock, and (for integrated agents) calls JIRA / Linear / Slack / GitHub / Notion / Salesforce / HubSpot / Zendesk / Asana / ClickUp / Monday / Trello / Confluence / GitLab / Intercom / Freshdesk / Stripe / QuickBooks / Twilio / PagerDuty.
3. Result is published to the `agent-results` SQS queue, picked up by an `agent-results` worker, persisted to `AgentRun.output` and traced step-by-step into `agent_traces` (DocumentDB).

## Security

- All ALB origins are private; CloudFront is the only public entrypoint.
- ECS task role policy is least-privilege per resource (S3 buckets, Kinesis stream ARN, SQS queue ARN, specific Bedrock model invocation).
- Cognito ID tokens carry `custom:orgId`; every API route asserts `req.orgId === resource.orgId`.
- Integration tokens are stored encrypted via AWS KMS-backed Secrets Manager; the database holds only opaque references in production.
- Stripe webhooks are signature-verified; all third-party webhooks land on `/webhooks/<provider>` and require a per-provider HMAC.
- All S3 buckets enforce TLS-only access policies and SSE-AES256 at rest.
- DocumentDB and Redis use TLS; Postgres uses TLS + IAM-DB authentication where possible.

## Scalability

- **API**: 2-N ECS Fargate tasks behind ALB, scaled on CPU + request count.
- **Bot**: long-lived ECS tasks; one task can host multiple Playwright browser contexts; horizontal scale by SQS-queue depth.
- **Agents**: FastAPI tasks with `asyncio.create_task` consumers; per-task SQS concurrency = 10. Add more tasks under load.
- **Transcribe**: each meeting opens its own Transcribe Streaming session, no shared limit.
- **Bedrock**: regionally throughput-limited; we configure provisioned throughput in production for Claude 3.5 Sonnet.

## Cost levers

- Switch live coaching to Claude 3 Haiku (cheaper) — already done.
- S3 lifecycle moves recordings to IA after 30 days, Glacier after 90, expires after 730.
- Kinesis On-Demand mode auto-scales without overpaying.
- DocumentDB transcripts collection is TTL-indexed (configurable per org plan).
