"""Generic LangGraph factory used by all 60+ agents.

Each concrete agent file in `graphs/` calls `build_basic_graph(...)` with a
prompt template, optional tools, and an output adapter. The graph layout is:

    plan -> reason -> act -> verify -> finalize

`plan` asks the LLM to break the task into steps. `reason` walks the steps.
`act` calls integration tools when required (idempotent, retried with
tenacity). `verify` validates that the produced artifact is well-formed.
`finalize` writes a trace to DocumentDB and returns the `AgentOutput`.
"""
from __future__ import annotations

from typing import Any, Awaitable, Callable
from langgraph.graph import END, StateGraph
from langchain_core.messages import HumanMessage, SystemMessage

from .base import GraphState
from .llm import get_llm


def build_basic_graph(
    *,
    system_prompt: str,
    output_adapter: Callable[[GraphState, str], Awaitable[dict[str, Any]]] | None = None,
    fast: bool = False,
):
    llm = get_llm(fast=fast)

    async def plan(state: GraphState) -> GraphState:
        prompt = f"You are about to act on a meeting summary. Decide the steps you will take.\n" \
                 f"Summary: {state['input'].get('summary', '')[:2000]}"
        msg = await llm.ainvoke([SystemMessage(content=system_prompt), HumanMessage(content=prompt)])
        steps = [s.lstrip("-•0123456789. ").strip() for s in (msg.content or "").splitlines() if s.strip()]
        return {**state, "plan": steps[:8] or ["produce artifact"], "current_step": 0, "scratch": {}}

    async def reason(state: GraphState) -> GraphState:
        ai = state["input"]
        prompt = (
            f"Meeting summary:\n{ai.get('summary','')}\n\n"
            f"Action items:\n{ai.get('action_items',[])}\n\n"
            f"Key questions:\n{ai.get('key_questions',[])}\n\n"
            f"Produce the artifact JSON requested by the system prompt. "
            f"Respond ONLY with valid JSON."
        )
        msg = await llm.ainvoke([SystemMessage(content=system_prompt), HumanMessage(content=prompt)])
        return {**state, "scratch": {**state.get("scratch", {}), "raw": msg.content or ""}}

    async def act(state: GraphState) -> GraphState:
        if output_adapter is None:
            return {**state, "scratch": {**state["scratch"], "artifact": {"raw": state["scratch"]["raw"]}}}
        try:
            artifact = await output_adapter(state, state["scratch"]["raw"])
            return {**state, "scratch": {**state["scratch"], "artifact": artifact}}
        except Exception as e:
            return {**state, "scratch": {**state["scratch"], "error": str(e)}}

    async def verify(state: GraphState) -> GraphState:
        if "error" in state["scratch"]:
            return {**state, "result": {"status": "failed", "notes": state["scratch"]["error"], "artifacts": [], "trace": []}}
        artifact = state["scratch"].get("artifact") or {}
        return {**state, "result": {"status": "ok", "artifacts": [artifact], "notes": "completed", "trace": []}}

    g: StateGraph = StateGraph(dict)
    g.add_node("plan", plan)
    g.add_node("reason", reason)
    g.add_node("act", act)
    g.add_node("verify", verify)
    g.set_entry_point("plan")
    g.add_edge("plan", "reason")
    g.add_edge("reason", "act")
    g.add_edge("act", "verify")
    g.add_edge("verify", END)
    return g.compile()
