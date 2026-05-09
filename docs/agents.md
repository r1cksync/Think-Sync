# Agent catalog

ThinkSync ships 60+ first-party agents. Each agent is a LangGraph state graph
running in the `agents` service; each is mirrored in
`shared/src/constants/agents.ts` (TS) and `agents/src/thinksync_agents/registry.py`
(Python). The two registries are kept in sync by hand.

## Categories

- **project_management** — JIRA, Linear, Asana, ClickUp, Monday, Trello, sprint-planner, risk-register, roadmap-syncer, OKR-tracker, milestone-detector, dependency-mapper.
- **communication** — Slack, Teams, email, follow-up scheduler, thank-you note, translation broadcaster, weekly digest, silent-attendee summarizer, cross-meeting callback, WhatsApp.
- **crm** — Salesforce / HubSpot call loggers, deal-stage advancer, contact enricher, lost-deal postmortem, champion detector.
- **engineering** — GitHub PR drafter, GitHub/GitLab issue creator, RFC drafter, incident postmortem, release notes, architecture diagram suggester, tech-debt cataloger.
- **knowledge** — Notion / Confluence page writer, glossary extractor, decision log, KB curator.
- **people** — hiring loop scorer, performance review helper, 1:1 follow-up, onboarding buddy, psych-safety monitor.
- **sales** — sales call coach, objection handler, battlecard updater, RFP helper.
- **support** — Zendesk / Intercom / Freshdesk creators.
- **finance** — expense extractor, invoice drafter, budget variance watcher.
- **compliance** — contract redline suggester, compliance flagger, PII redactor.
- **analytics** — NPS analyzer, topic trend analyzer.
- **productivity** — filler word coach, calendar overload detector.
- **meta** — meta orchestrator, retry doctor, explainability narrator.

## Lifecycle

Every agent run progresses through:

1. **plan** — LLM proposes 1-8 steps from the meeting summary.
2. **reason** — LLM produces the artifact JSON described in the agent's system prompt.
3. **act** — output adapter calls the integration (or no-ops in dry-run mode).
4. **verify** — validate the artifact and capture the run status.
5. **finalize** — persist trace to DocumentDB, return `AgentOutput`.

## Adding a new agent

1. Add an `AgentSpec` in both `shared/src/constants/agents.ts` and `agents/src/thinksync_agents/registry.py`.
2. Add a system prompt to `PROMPTS` in `agents/src/thinksync_agents/graphs.py`.
3. If the agent calls an integration, write an output adapter and add it to `ADAPTERS`.
4. Reference it in your org's `AgentConfig` (`enabled: true`) and trigger a meeting to see it run.

## Triggers

- `meeting_finalized` (most agents)
- `action_item_detected` (PM agents)
- `key_question_detected` (sales/support agents)
- `sentiment_drop` (psych-safety monitor)
- `risk_detected` (risk register, GitHub issue creator)
- `manual` (on-demand from the UI)
- `scheduled` (broadcast newsletter, sprint planner, calendar overload detector)
