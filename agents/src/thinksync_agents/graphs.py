"""Concrete agent graph builders. Every slug in REGISTRY has a builder here.

For agents that need an external integration, the builder closes over
the relevant tool function from `tools.py`. For purely text-producing
agents, the basic graph is enough.

This module exposes a single function `get_graph(slug)` returning a compiled
LangGraph runnable.
"""
from __future__ import annotations

import json
from typing import Any
from functools import lru_cache

from .graph_factory import build_basic_graph
from .base import GraphState
from . import tools as T

PROMPTS: dict[str, str] = {
    "jira-ticket-creator": "Convert each action item into a JIRA issue with summary, description, acceptance criteria, story points (1/2/3/5/8), labels, and optional epic. Output a JSON array `issues` with these fields.",
    "linear-issue-creator": "Convert each action item into a Linear issue with title, markdown description, priority (1-4), labels, and estimate. Output a JSON array `issues`.",
    "asana-task-creator": "Convert each action item into an Asana task with name, notes (markdown), due_date (ISO), tags, project hint. Output JSON array `tasks`.",
    "clickup-task-creator": "Convert each action item into a ClickUp task with name, description, priority (1-4), tags, due_date. Output JSON array `tasks`.",
    "monday-item-creator": "Convert each action item into a Monday.com item with name, status, person, date. Output JSON array `items`.",
    "trello-card-creator": "Convert each action item into a Trello card with name, desc, due, labels, checklist. Output JSON array `cards`.",
    "sprint-planner": "From the standup transcript, propose a balanced sprint backlog grouped by team member, with capacity-aware story-point allocation. Output JSON object `sprint`.",
    "risk-register-updater": "Detect risks discussed and output a JSON array `risks` with title, owner, likelihood (low/med/high), impact (low/med/high), mitigation.",
    "roadmap-syncer": "Identify roadmap-impacting decisions. Output JSON array `roadmap_updates` with item, old_state, new_state, reason.",
    "okr-tracker": "Map every action item to one or more OKR keys. Output JSON array `okr_updates` with okr, action_item_id, delta_pct.",
    "milestone-detector": "Detect changes to milestone dates. Output JSON array `milestone_changes`.",
    "dependency-mapper": "Identify cross-team dependencies. Output JSON array `dependencies` with from_issue, to_issue, type (blocks/relates/duplicates).",
    "slack-summary-poster": "Compose a Slack message with header, 5-bullet TL;DR, action items, and emoji reactions hint. Output JSON `{ text, blocks }`.",
    "teams-summary-poster": "Compose a Microsoft Teams adaptive card payload summarizing the meeting. Output JSON `{ card }`.",
    "email-recap-sender": "Compose a recap email: subject, html, plain. Output JSON `{ subject, html, plain }`.",
    "follow-up-scheduler": "Detect meetings to schedule. Output JSON array `follow_ups` with title, attendees, when, duration_min.",
    "thank-you-note-writer": "Draft a personal thank-you note (subject + html) for each external attendee. Output JSON array `notes`.",
    "translation-broadcaster": "Translate the summary into the requested target languages. Output JSON `{ translations: { lang: text } }`.",
    "broadcast-newsletter": "Compile a Friday digest of this week's meetings. Output JSON `{ subject, html }`.",
    "silent-attendee-summarizer": "Identify attendees who didn't speak much and write a tailored recap for each. Output JSON array `recaps`.",
    "cross-meeting-callback": "Identify references to prior commitments. Output JSON array `callbacks` with prior_meeting_id, statement, status.",
    "whatsapp-recap": "Compose a 280-char WhatsApp summary. Output JSON `{ text }`.",
    "salesforce-call-logger": "Generate a Salesforce Task payload: subject, comments, related_to, status. Output JSON `task`.",
    "hubspot-call-logger": "Generate a HubSpot engagement payload. Output JSON `engagement`.",
    "deal-stage-advancer": "Score the call on BANT/MEDDIC and recommend a stage change. Output JSON `{ score, recommendation, evidence }`.",
    "contact-enricher": "List new contacts and what to enrich for each. Output JSON array `enrichments`.",
    "lost-deal-postmortem": "Produce a structured postmortem: timeline, root_causes, missed_signals, lessons. Output JSON `postmortem`.",
    "champion-detector": "Identify likely champions in the buying committee. Output JSON array `champions`.",
    "github-pr-drafter": "Draft a PR description / spec doc with sections Context, Decision, Plan, Risks. Output JSON `{ title, body }`.",
    "github-issue-creator": "Create GitHub issues from action items / risks. Output JSON array `issues` with title, body (markdown), labels.",
    "gitlab-issue-creator": "Create GitLab issues. Output JSON array `issues` with title, description, labels, milestone.",
    "rfc-drafter": "Convert design discussion into an RFC: Context, Goals, Non-goals, Proposal, Alternatives, Open Questions. Output JSON `rfc`.",
    "incident-postmortem": "Produce a 5-whys postmortem: incident, impact, timeline, root_cause, action_items. Output JSON `postmortem`.",
    "release-notes-writer": "Compile release notes grouped by Features/Improvements/Fixes. Output JSON `notes`.",
    "architecture-diagram-suggester": "Generate a Mermaid `graph TD` diagram of the discussed architecture. Output JSON `{ mermaid }`.",
    "tech-debt-cataloger": "List tech-debt mentions with area, severity, suggested_fix. Output JSON array `debt`.",
    "notion-page-writer": "Compose a Notion page (markdown) summarizing the meeting with structured headings. Output JSON `{ title, markdown }`.",
    "confluence-page-writer": "Compose a Confluence page (storage XML or markdown). Output JSON `{ title, markdown }`.",
    "glossary-extractor": "Extract new domain terms with definitions. Output JSON array `glossary`.",
    "decision-log": "List decisions made with owner, rationale. Output JSON array `decisions`.",
    "knowledge-base-curator": "Identify KB articles needing updates due to conflicts in the meeting. Output JSON array `kb_updates`.",
    "hiring-loop-scorer": "Score candidate on Communication, Technical, Culture, Ownership (1-5) with evidence. Output JSON `score`.",
    "performance-review-helper": "Draft 360-style review notes from a 1:1. Output JSON `review`.",
    "one-on-one-followup": "Capture 1:1 commitments, blockers, growth topics. Output JSON `followup`.",
    "onboarding-buddy": "Build a 30-60-90 onboarding plan. Output JSON `plan`.",
    "psych-safety-monitor": "Detect signs of low psychological safety with severity (low/med/high). Output JSON `signal`.",
    "sales-call-coach": "Give the rep a private coaching summary: strengths, growth areas, drills. Output JSON `coaching`.",
    "objection-handler": "List objections raised with suggested rebuttals. Output JSON array `objections`.",
    "battlecard-updater": "Capture competitor mentions and update battlecards. Output JSON array `battlecard_updates`.",
    "rfp-helper": "Answer RFP questions raised. Output JSON array `answers`.",
    "zendesk-ticket-creator": "Create Zendesk tickets. Output JSON array `tickets`.",
    "intercom-conversation-creator": "Log Intercom conversations. Output JSON array `conversations`.",
    "freshdesk-ticket-creator": "Create Freshdesk tickets. Output JSON array `tickets`.",
    "expense-extractor": "Extract spend commitments. Output JSON array `expenses` with amount, currency, category.",
    "invoice-drafter": "Draft invoices from agreed-upon contracts. Output JSON array `invoices`.",
    "budget-variance-watcher": "Flag budget overruns. Output JSON array `variances`.",
    "contract-redline-suggester": "Suggest contract redlines. Output JSON array `redlines`.",
    "compliance-flagger": "Flag PII / regulated content. Output JSON array `flags`.",
    "pii-redactor": "Produce a redacted version of the summary. Output JSON `{ redacted_summary }`.",
    "nps-analyzer": "Estimate NPS sentiment with score (-100..100) and rationale. Output JSON `nps`.",
    "topic-trend-analyzer": "List topics with frequency this week vs prior week. Output JSON array `trends`.",
    "filler-word-coach": "Count filler words per speaker and suggest drills. Output JSON array `coaching`.",
    "calendar-overload-detector": "Suggest meetings to decline / shorten. Output JSON array `suggestions`.",
    "meta-orchestrator": "Decide which downstream agent slugs to fire for this meeting. Output JSON array `agents` with slug + reason.",
    "retry-doctor": "Diagnose a failing agent run and propose adjusted prompt + retry policy. Output JSON `fix`.",
    "explainability-narrator": "Generate a human-readable narrative of an agent run. Output JSON `{ narrative }`.",
}


def _parse_json(raw: str) -> Any:
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.strip("`")
        if raw.startswith("json\n"):
            raw = raw[5:]
    try:
        return json.loads(raw)
    except Exception:
        # find first { or [
        for i, ch in enumerate(raw):
            if ch in "{[":
                try:
                    return json.loads(raw[i:])
                except Exception:
                    break
        return {"raw": raw}


async def _passthrough_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    return {"type": state["input"]["agent_slug"], "payload": _parse_json(raw)}


async def _jira_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    parsed = _parse_json(raw)
    issues = parsed.get("issues", []) if isinstance(parsed, dict) else []
    token = state["input"]["integration_tokens"].get("jira")
    if not token or not issues:
        return {"type": "jira_dryrun", "payload": parsed}
    project = state["input"].get("config", {}).get("jira_project", "TS")
    out = []
    for issue in issues[:10]:
        out.append(await T.jira_create_issue(token, project, issue.get("summary", ""), issue.get("description", "")))
    return {"type": "jira_issues", "items": out}


async def _slack_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    parsed = _parse_json(raw)
    token = state["input"]["integration_tokens"].get("slack")
    channel = state["input"].get("config", {}).get("slack_channel", "#meetings")
    if not token:
        return {"type": "slack_dryrun", "payload": parsed}
    text = parsed.get("text", "ThinkSync recap") if isinstance(parsed, dict) else "Recap"
    blocks = parsed.get("blocks") if isinstance(parsed, dict) else None
    return await T.slack_post_message(token, channel, text, blocks)


async def _github_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    parsed = _parse_json(raw)
    issues = parsed.get("issues", []) if isinstance(parsed, dict) else []
    token = state["input"]["integration_tokens"].get("github")
    repo = state["input"].get("config", {}).get("github_repo")
    if not token or not repo or not issues:
        return {"type": "github_dryrun", "payload": parsed}
    out = []
    for i in issues[:10]:
        out.append(await T.github_create_issue(token, repo, i.get("title", ""), i.get("body", ""), i.get("labels", [])))
    return {"type": "github_issues", "items": out}


async def _notion_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    parsed = _parse_json(raw)
    token = state["input"]["integration_tokens"].get("notion")
    db = state["input"].get("config", {}).get("notion_db")
    if not token or not db:
        return {"type": "notion_dryrun", "payload": parsed}
    title = parsed.get("title", "ThinkSync Meeting Notes") if isinstance(parsed, dict) else "Notes"
    content = parsed.get("markdown", "") if isinstance(parsed, dict) else ""
    return await T.notion_create_page(token, db, title, content)


async def _linear_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    parsed = _parse_json(raw)
    issues = parsed.get("issues", []) if isinstance(parsed, dict) else []
    token = state["input"]["integration_tokens"].get("linear")
    team = state["input"].get("config", {}).get("linear_team_id")
    if not token or not team or not issues:
        return {"type": "linear_dryrun", "payload": parsed}
    out = []
    for i in issues[:10]:
        out.append(await T.linear_create_issue(token, team, i.get("title", ""), i.get("description", ""),
                                                i.get("priority", 0), i.get("labels", [])))
    return {"type": "linear_issues", "items": out}


async def _asana_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    parsed = _parse_json(raw)
    tasks = parsed.get("tasks", []) if isinstance(parsed, dict) else []
    token = state["input"]["integration_tokens"].get("asana")
    project = state["input"].get("config", {}).get("asana_project_id")
    if not token or not project or not tasks:
        return {"type": "asana_dryrun", "payload": parsed}
    out = []
    for t in tasks[:10]:
        out.append(await T.asana_create_task(token, project, t.get("name", ""), t.get("notes", ""),
                                                t.get("due_date")))
    return {"type": "asana_tasks", "items": out}


async def _clickup_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    parsed = _parse_json(raw)
    tasks = parsed.get("tasks", []) if isinstance(parsed, dict) else []
    token = state["input"]["integration_tokens"].get("clickup")
    list_id = state["input"].get("config", {}).get("clickup_list_id")
    if not token or not list_id or not tasks:
        return {"type": "clickup_dryrun", "payload": parsed}
    out = []
    for t in tasks[:10]:
        out.append(await T.clickup_create_task(token, list_id, t.get("name", ""), t.get("description", ""),
                                                  t.get("priority", 3)))
    return {"type": "clickup_tasks", "items": out}


async def _monday_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    parsed = _parse_json(raw)
    items = parsed.get("items", []) if isinstance(parsed, dict) else []
    token = state["input"]["integration_tokens"].get("monday")
    board = state["input"].get("config", {}).get("monday_board_id")
    if not token or not board or not items:
        return {"type": "monday_dryrun", "payload": parsed}
    out = []
    for i in items[:10]:
        out.append(await T.monday_create_item(token, board, i.get("name", ""), i.get("column_values")))
    return {"type": "monday_items", "items": out}


async def _trello_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    parsed = _parse_json(raw)
    cards = parsed.get("cards", []) if isinstance(parsed, dict) else []
    token = state["input"]["integration_tokens"].get("trello")
    list_id = state["input"].get("config", {}).get("trello_list_id")
    if not token or not list_id or not cards:
        return {"type": "trello_dryrun", "payload": parsed}
    out = []
    for c in cards[:10]:
        out.append(await T.trello_create_card(token, list_id, c.get("name", ""), c.get("desc", ""), c.get("due")))
    return {"type": "trello_cards", "items": out}


async def _salesforce_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    parsed = _parse_json(raw)
    task = parsed.get("task") if isinstance(parsed, dict) else None
    token = state["input"]["integration_tokens"].get("salesforce")
    if not token or not task:
        return {"type": "salesforce_dryrun", "payload": parsed}
    return await T.salesforce_create_task(token, task.get("subject", "ThinkSync call"),
                                            task.get("comments", ""), task.get("related_to"), task.get("who_id"))


async def _hubspot_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    parsed = _parse_json(raw)
    eng = parsed.get("engagement") if isinstance(parsed, dict) else None
    token = state["input"]["integration_tokens"].get("hubspot")
    if not token or not eng:
        return {"type": "hubspot_dryrun", "payload": parsed}
    return await T.hubspot_log_engagement(token, eng.get("owner_id", ""), eng.get("body", ""), eng.get("contact_ids"))


async def _gitlab_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    parsed = _parse_json(raw)
    issues = parsed.get("issues", []) if isinstance(parsed, dict) else []
    token = state["input"]["integration_tokens"].get("gitlab")
    project = state["input"].get("config", {}).get("gitlab_project_id")
    if not token or not project or not issues:
        return {"type": "gitlab_dryrun", "payload": parsed}
    out = []
    for i in issues[:10]:
        out.append(await T.gitlab_create_issue(token, project, i.get("title", ""), i.get("description", ""),
                                                 i.get("labels", [])))
    return {"type": "gitlab_issues", "items": out}


async def _confluence_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    parsed = _parse_json(raw)
    token = state["input"]["integration_tokens"].get("confluence")
    space = state["input"].get("config", {}).get("confluence_space_key")
    if not token or not space:
        return {"type": "confluence_dryrun", "payload": parsed}
    title = parsed.get("title", "ThinkSync Notes") if isinstance(parsed, dict) else "Notes"
    md = parsed.get("markdown", "") if isinstance(parsed, dict) else ""
    return await T.confluence_create_page(token, space, title, md)


async def _zendesk_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    parsed = _parse_json(raw)
    tickets = parsed.get("tickets", []) if isinstance(parsed, dict) else []
    token = state["input"]["integration_tokens"].get("zendesk")
    if not token or not tickets:
        return {"type": "zendesk_dryrun", "payload": parsed}
    out = []
    for t in tickets[:10]:
        out.append(await T.zendesk_create_ticket(token, t.get("subject", ""), t.get("body", ""),
                                                   t.get("priority", "normal")))
    return {"type": "zendesk_tickets", "items": out}


async def _freshdesk_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    parsed = _parse_json(raw)
    tickets = parsed.get("tickets", []) if isinstance(parsed, dict) else []
    token = state["input"]["integration_tokens"].get("freshdesk")
    if not token or not tickets:
        return {"type": "freshdesk_dryrun", "payload": parsed}
    out = []
    for t in tickets[:10]:
        out.append(await T.freshdesk_create_ticket(token, t.get("subject", ""), t.get("description", ""),
                                                     t.get("email", ""), t.get("priority", 2)))
    return {"type": "freshdesk_tickets", "items": out}


async def _intercom_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    parsed = _parse_json(raw)
    convs = parsed.get("conversations", []) if isinstance(parsed, dict) else []
    token = state["input"]["integration_tokens"].get("intercom")
    if not token or not convs:
        return {"type": "intercom_dryrun", "payload": parsed}
    out = []
    for c in convs[:10]:
        out.append(await T.intercom_create_conversation(token, c.get("user_id", ""), c.get("body", "")))
    return {"type": "intercom_conversations", "items": out}


async def _teams_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    parsed = _parse_json(raw)
    token = state["input"]["integration_tokens"].get("teams")
    webhook = state["input"].get("config", {}).get("teams_webhook_url") or (token or {}).get("webhook_url")
    card = parsed.get("card") if isinstance(parsed, dict) else None
    if not webhook or not card:
        return {"type": "teams_dryrun", "payload": parsed}
    return await T.teams_post_card(token or {}, webhook, card)


async def _email_adapter(state: GraphState, raw: str) -> dict[str, Any]:
    parsed = _parse_json(raw)
    token = state["input"]["integration_tokens"].get("internal_email")
    to = state["input"].get("config", {}).get("recap_recipients", [])
    if not token or not to or not isinstance(parsed, dict):
        return {"type": "email_dryrun", "payload": parsed}
    return await T.email_send(token, to, parsed.get("subject", "ThinkSync recap"), parsed.get("html", ""))


ADAPTERS = {
    "jira-ticket-creator": _jira_adapter,
    "linear-issue-creator": _linear_adapter,
    "asana-task-creator": _asana_adapter,
    "clickup-task-creator": _clickup_adapter,
    "monday-item-creator": _monday_adapter,
    "trello-card-creator": _trello_adapter,
    "github-pr-drafter": _github_adapter,
    "github-issue-creator": _github_adapter,
    "gitlab-issue-creator": _gitlab_adapter,
    "slack-summary-poster": _slack_adapter,
    "teams-summary-poster": _teams_adapter,
    "email-recap-sender": _email_adapter,
    "thank-you-note-writer": _email_adapter,
    "broadcast-newsletter": _email_adapter,
    "follow-up-scheduler": _email_adapter,
    "salesforce-call-logger": _salesforce_adapter,
    "hubspot-call-logger": _hubspot_adapter,
    "notion-page-writer": _notion_adapter,
    "confluence-page-writer": _confluence_adapter,
    "rfc-drafter": _notion_adapter,
    "zendesk-ticket-creator": _zendesk_adapter,
    "freshdesk-ticket-creator": _freshdesk_adapter,
    "intercom-conversation-creator": _intercom_adapter,
}


@lru_cache(maxsize=128)
def get_graph(slug: str):
    # Specialized agents use multi-step graphs (self-critique, fan-out, 5-whys).
    from .specialized_graphs import SPECIAL_GRAPHS
    if slug in SPECIAL_GRAPHS:
        return SPECIAL_GRAPHS[slug]()
    prompt = PROMPTS.get(slug, "Produce the requested artifact as JSON.")
    adapter = ADAPTERS.get(slug, _passthrough_adapter)
    return build_basic_graph(system_prompt=prompt, output_adapter=adapter)
