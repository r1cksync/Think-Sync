# ThinkSync

AI meeting intelligence platform. A read.ai clone with deeper analytics, 60+ LangGraph agents, JIRA/Linear/Slack/CRM automation, and Apple-grade landing-page motion design.

## Monorepo layout

| Path | Purpose |
| --- | --- |
| `frontend/` | Next.js 14 App Router web client (landing + dashboard + report viewer) |
| `backend/` | Express + Prisma REST + WebSocket API |
| `bot/` | Headless meeting bot (Puppeteer/Playwright, ECS Fargate) |
| `agents/` | LangGraph multi-agent orchestrator (Python) |
| `infra/` | Terraform modules + AWS CLI bootstrap scripts |
| `shared/` | Shared TS types and constants |
| `docs/` | Architecture, runbook, agent catalogue |

## Quick start

```powershell
# 1. Bootstrap AWS account + Terraform state backend
npm run aws:bootstrap

# 2. Provision all AWS resources
npm run tf:apply

# 3. Materialize .env.aws from Terraform outputs
npm run aws:env

# 4. Install + run locally
npm install
npm run dev
```

See `docs/ENV_SETUP.md` for every third-party credential you must obtain manually.

## Tech stack

- **Frontend:** Next.js 14, React 18, TypeScript, TailwindCSS, shadcn/ui, Framer Motion, Lenis, GSAP, R3F.
- **Backend:** Node 20, Express, Prisma, PostgreSQL (RDS), DocumentDB, Redis (ElastiCache), Socket.IO.
- **Bot:** Playwright + Chromium on ECS Fargate, xvfb, Kinesis audio fan-out.
- **Agents:** Python 3.11, LangGraph, LangChain, Pydantic, Bedrock.
- **AWS:** Cognito, RDS, DocumentDB, ElastiCache, S3, SQS, Kinesis, Bedrock, Transcribe, Comprehend, OpenSearch Serverless, SES, SNS, CloudFront, WAF, ECS Fargate, Lambda, EventBridge, Secrets Manager, SSM, X-Ray, CloudWatch.
- **IaC:** Terraform.

See `prompt.txt` for the full master spec and `PROGRESS.md` for current status.
