# Onboarding — get a dev environment running

Pre-requisites: Windows 11 / macOS / Linux; PowerShell 7+; Node 20; Python 3.11; Docker Desktop; AWS CLI v2 with `aws configure` done; Terraform 1.8+.

## 1. Clone & install

```powershell
git clone <repo> thinksync
cd thinksync
npm install
cd agents ; pip install -e ".[dev]" ; cd ..
```

## 2. Provision AWS

```powershell
./infra/scripts/bootstrap.ps1 -Environment dev -Region us-east-1 -AppUrl http://localhost:3000
```

This runs Terraform end-to-end and writes merged `.env` files into `backend/.env`, `bot/.env`, `agents/.env`, and `frontend/.env.local`.

> Bedrock model access must be enabled once per account in the AWS console.

## 3. Fill in third-party secrets

See [ENV_SETUP.md](../ENV_SETUP.md). At minimum, for a useful local environment:

- Stripe (test keys are fine).
- Slack (sandbox workspace).
- One PM tool (JIRA or Linear).

## 4. Run migrations + seed

```powershell
cd backend
npx prisma migrate deploy
npx prisma db seed
cd ..
```

## 5. Start services

```powershell
npm run dev                     # frontend + backend via turbo
# in another terminal:
cd bot ; npm run dev
# in another terminal:
cd agents ; uvicorn thinksync_agents.main:app --reload --port 8081
```

Open <http://localhost:3000>, sign up with a real email, confirm via the code Cognito sends.

## 6. Run a real meeting locally

1. From the dashboard, click **New meeting** → paste a Google Meet / Zoom / Teams link.
2. The bot picks up the job from SQS, joins the call, and live transcript starts streaming back to the UI.
3. End the meeting → analytics finalize → enabled agents fire.

## Project layout

```
shared/      – TS types and the canonical 60+ agent registry
backend/     – Express + Prisma + Socket.io API + BullMQ workers
frontend/    – Next.js 14 App Router + Framer Motion + Lenis
bot/         – Playwright headless meeting joiner
agents/      – FastAPI + LangGraph 60+ agents
infra/       – Terraform stack + PowerShell bootstrap/env scripts
docs/        – architecture, security, runbook, onboarding
```

## Tips

- Run `npm run type-check` before opening a PR — CI rejects type errors.
- The agents repo prefers `ruff` + `mypy`; CI runs both.
- Use `pnpm db:studio` (or `npx prisma studio`) to inspect data while developing.
