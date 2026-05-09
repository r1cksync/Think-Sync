"""Shared LangGraph state and base graph factory.

Every agent receives the same `AgentInput`:
  * meeting_id, org_id, transcript text, action_items, key_questions,
    chapters, participants, integration_tokens (resolved from Secrets Manager).
And returns an `AgentOutput`:
  * status: ok | skipped | failed
  * artifacts: list of {type, url, payload}
  * notes: short human-readable explanation
  * trace: list of intermediate reasoning steps for explainability.
"""
from __future__ import annotations

from typing import Any, TypedDict


class AgentInput(TypedDict, total=False):
    meeting_id: str
    org_id: str
    agent_slug: str
    transcript: str
    action_items: list[dict[str, Any]]
    key_questions: list[dict[str, Any]]
    chapters: list[dict[str, Any]]
    participants: list[dict[str, Any]]
    summary: str
    integration_tokens: dict[str, Any]
    config: dict[str, Any]


class AgentOutput(TypedDict, total=False):
    status: str
    artifacts: list[dict[str, Any]]
    notes: str
    trace: list[dict[str, Any]]


class GraphState(TypedDict, total=False):
    input: AgentInput
    plan: list[str]
    current_step: int
    scratch: dict[str, Any]
    result: AgentOutput
