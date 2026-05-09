"""Specialized graph builders for high-value, multi-step agents.

The generic `build_basic_graph` runs plan→reason→act→verify in a straight
line. The agents in this module need richer flows: a coach that critiques
itself before emitting, a hiring scorer that runs three parallel rubrics,
a standup curator that diffs against the previous day, etc. Each builder
returns a compiled LangGraph runnable that conforms to the same
`GraphState` contract so `registry.compile_graphs` can swap them in.
"""
from __future__ import annotations

import json
from typing import Any
from langgraph.graph import END, StateGraph
from langchain_core.messages import HumanMessage, SystemMessage

from .base import GraphState
from .llm import get_llm


def _extract_json(raw: str) -> Any:
    raw = raw.strip().strip("`")
    if raw.startswith("json\n"):
        raw = raw[5:]
    try:
        return json.loads(raw)
    except Exception:
        for i, ch in enumerate(raw):
            if ch in "{[":
                try:
                    return json.loads(raw[i:])
                except Exception:
                    break
        return {"raw": raw}


# ---------------------------------------------------------------------------
# Deal-coach: a self-critique loop that grades a sales call on MEDDIC, drafts
# a coaching note, then asks itself "what did I miss?" before emitting.
# ---------------------------------------------------------------------------

DEAL_COACH_SYSTEM = (
    "You are a senior sales-enablement coach. You score B2B sales calls on the"
    " MEDDIC framework (Metrics, Economic buyer, Decision criteria, Decision"
    " process, Identify pain, Champion). For each pillar give a 1-5 score with"
    " evidence quoted from the transcript. Then propose 3 specific drills the"
    " AE should run before the next call."
)


def build_deal_coach_graph():
    llm_fast = get_llm(fast=True)
    llm_smart = get_llm(fast=False)

    async def score(state: GraphState) -> GraphState:
        ai = state["input"]
        prompt = (
            "Transcript excerpt:\n" + ai.get("transcript", ai.get("summary", ""))[:6000] +
            "\n\nReturn JSON: { \"meddic\": { \"metrics\": {score, evidence}, "
            "\"economic_buyer\": {...}, \"decision_criteria\": {...}, "
            "\"decision_process\": {...}, \"identify_pain\": {...}, \"champion\": {...} }, "
            "\"drills\": [\"…\", \"…\", \"…\"] }"
        )
        msg = await llm_smart.ainvoke([SystemMessage(content=DEAL_COACH_SYSTEM), HumanMessage(content=prompt)])
        return {**state, "scratch": {"first_pass": _extract_json(msg.content or "")}}

    async def critique(state: GraphState) -> GraphState:
        first = state["scratch"]["first_pass"]
        prompt = (
            "You wrote this MEDDIC scorecard:\n" + json.dumps(first)[:4000] +
            "\n\nNow play devil's advocate. What evidence is weak? Which scores are too"
            " generous? Which drills are generic? Reply with JSON: "
            "{ \"weak_evidence\": [...], \"score_adjustments\": {pillar: delta}, \"better_drills\": [...] }"
        )
        msg = await llm_fast.ainvoke([SystemMessage(content=DEAL_COACH_SYSTEM), HumanMessage(content=prompt)])
        return {**state, "scratch": {**state["scratch"], "critique": _extract_json(msg.content or "")}}

    async def finalize(state: GraphState) -> GraphState:
        first = state["scratch"]["first_pass"]
        crit = state["scratch"]["critique"]
        # apply score adjustments from the critique pass
        meddic = first.get("meddic", {}) if isinstance(first, dict) else {}
        for pillar, delta in (crit.get("score_adjustments", {}) or {}).items():
            try:
                cur = meddic.get(pillar, {}).get("score", 0)
                meddic[pillar]["score"] = max(1, min(5, int(cur) + int(delta)))
            except Exception:
                continue
        drills = (crit.get("better_drills") or first.get("drills") or [])[:3]
        artifact = {"type": "deal_coach", "meddic": meddic, "drills": drills, "weak_evidence": crit.get("weak_evidence", [])}
        return {**state, "result": {"status": "ok", "artifacts": [artifact], "notes": "coached", "trace": []}}

    g: StateGraph = StateGraph(dict)
    g.add_node("score", score)
    g.add_node("critique", critique)
    g.add_node("finalize", finalize)
    g.set_entry_point("score")
    g.add_edge("score", "critique")
    g.add_edge("critique", "finalize")
    g.add_edge("finalize", END)
    return g.compile()


# ---------------------------------------------------------------------------
# Hiring loop scorer: runs three parallel rubrics (technical, communication,
# culture) and merges them with a weighted average.
# ---------------------------------------------------------------------------

HIRING_SYSTEM = (
    "You are an interviewer rubric. Score the candidate ONLY on the dimension"
    " specified, with explicit evidence quoted from the transcript. 1=poor,"
    " 5=exceptional. Be calibrated: a 5 means 'top 5% of all candidates I have"
    " ever interviewed'. Refuse to inflate."
)

DIMENSIONS = {
    "technical": "depth of technical reasoning, problem decomposition, trade-off awareness",
    "communication": "clarity, structure, listening, ability to explain to non-experts",
    "culture": "ownership, collaboration, growth mindset, alignment with company values",
    "ownership": "bias for action, willingness to push back, accountability for outcomes",
}
WEIGHTS = {"technical": 0.4, "communication": 0.2, "culture": 0.2, "ownership": 0.2}


def build_hiring_loop_graph():
    llm = get_llm(fast=False)

    async def fanout(state: GraphState) -> GraphState:
        return {**state, "scratch": {"dimensions": {}}}

    def make_rubric(dim_key: str, dim_help: str):
        async def node(state: GraphState) -> GraphState:
            ai = state["input"]
            prompt = (
                f"Dimension: {dim_key} — {dim_help}\n"
                f"Transcript:\n{ai.get('transcript', ai.get('summary',''))[:5000]}\n\n"
                "Reply JSON: {score: 1-5, evidence: [string,…], red_flags: [string,…]}"
            )
            msg = await llm.ainvoke([SystemMessage(content=HIRING_SYSTEM), HumanMessage(content=prompt)])
            parsed = _extract_json(msg.content or "")
            dims = state["scratch"].get("dimensions", {})
            dims[dim_key] = parsed
            return {**state, "scratch": {**state["scratch"], "dimensions": dims}}
        node.__name__ = f"score_{dim_key}"
        return node

    async def merge(state: GraphState) -> GraphState:
        dims = state["scratch"]["dimensions"]
        total = 0.0
        max_total = 0.0
        for k, w in WEIGHTS.items():
            try:
                s = float(dims.get(k, {}).get("score", 0))
                total += s * w
                max_total += 5 * w
            except Exception:
                continue
        overall = round((total / max_total) * 5, 2) if max_total else 0
        recommendation = (
            "STRONG_HIRE" if overall >= 4.3 else
            "HIRE" if overall >= 3.6 else
            "NO_HIRE" if overall <= 2.5 else
            "LEAN_HIRE"
        )
        artifact = {
            "type": "hiring_score",
            "overall": overall,
            "recommendation": recommendation,
            "dimensions": dims,
        }
        return {**state, "result": {"status": "ok", "artifacts": [artifact], "notes": "scored", "trace": []}}

    g: StateGraph = StateGraph(dict)
    g.add_node("fanout", fanout)
    for k, h in DIMENSIONS.items():
        g.add_node(f"score_{k}", make_rubric(k, h))
    g.add_node("merge", merge)
    g.set_entry_point("fanout")
    # serial fan-in (LangGraph 0.x doesn't support true parallel branches without channels — sequential is fine)
    prev = "fanout"
    for k in DIMENSIONS:
        g.add_edge(prev, f"score_{k}")
        prev = f"score_{k}"
    g.add_edge(prev, "merge")
    g.add_edge("merge", END)
    return g.compile()


# ---------------------------------------------------------------------------
# Standup curator: diffs today's commitments against yesterday's standup,
# detects rolled-over items, and emits a Slack-ready digest.
# ---------------------------------------------------------------------------

STANDUP_SYSTEM = (
    "You curate engineering standups. Be terse. Surface BLOCKERS first, then"
    " ROLLOVERS (work that was promised yesterday and is still WIP), then"
    " WINS. Never invent commitments that were not stated."
)


def build_standup_graph():
    llm = get_llm(fast=True)

    async def extract(state: GraphState) -> GraphState:
        ai = state["input"]
        prompt = (
            f"Today's standup transcript:\n{ai.get('transcript', ai.get('summary',''))[:5000]}\n\n"
            "Reply JSON: { commitments: [{owner, text}], blockers: [{owner, text, asks}], "
            "wins: [{owner, text}] }"
        )
        msg = await llm.ainvoke([SystemMessage(content=STANDUP_SYSTEM), HumanMessage(content=prompt)])
        return {**state, "scratch": {"today": _extract_json(msg.content or "")}}

    async def diff(state: GraphState) -> GraphState:
        today = state["scratch"]["today"]
        yesterday = state["input"].get("prior", {}).get("commitments", [])
        if not yesterday:
            return {**state, "scratch": {**state["scratch"], "rollovers": []}}
        # Ask the model to fuzzy-match today's commitments vs yesterday's.
        prompt = (
            "Yesterday's commitments:\n" + json.dumps(yesterday)[:2000] +
            "\nToday's commitments:\n" + json.dumps(today.get("commitments", []))[:2000] +
            "\n\nWhich commitments from yesterday are unfulfilled or rolled over? "
            "Reply JSON: { rollovers: [{owner, text, days_old}] }"
        )
        msg = await llm.ainvoke([SystemMessage(content=STANDUP_SYSTEM), HumanMessage(content=prompt)])
        parsed = _extract_json(msg.content or "")
        return {**state, "scratch": {**state["scratch"], "rollovers": parsed.get("rollovers", [])}}

    async def render(state: GraphState) -> GraphState:
        today = state["scratch"]["today"]
        rolls = state["scratch"].get("rollovers", [])
        lines: list[str] = []
        if today.get("blockers"):
            lines.append("🚧 *Blockers*")
            for b in today["blockers"][:6]:
                lines.append(f"• *{b.get('owner','?')}*: {b.get('text','')} — _asks: {b.get('asks','')}_")
            lines.append("")
        if rolls:
            lines.append("🔁 *Rollovers*")
            for r in rolls[:6]:
                lines.append(f"• *{r.get('owner','?')}*: {r.get('text','')} ({r.get('days_old', 1)}d)")
            lines.append("")
        if today.get("wins"):
            lines.append("🎉 *Wins*")
            for w in today["wins"][:6]:
                lines.append(f"• *{w.get('owner','?')}*: {w.get('text','')}")
        artifact = {
            "type": "standup_digest",
            "slack_text": "\n".join(lines),
            "today": today,
            "rollovers": rolls,
        }
        return {**state, "result": {"status": "ok", "artifacts": [artifact], "notes": "ready", "trace": []}}

    g: StateGraph = StateGraph(dict)
    g.add_node("extract", extract)
    g.add_node("diff", diff)
    g.add_node("render", render)
    g.set_entry_point("extract")
    g.add_edge("extract", "diff")
    g.add_edge("diff", "render")
    g.add_edge("render", END)
    return g.compile()


# ---------------------------------------------------------------------------
# Incident postmortem: 5-whys cascade with a max depth of 5 to avoid loops.
# ---------------------------------------------------------------------------

POSTMORTEM_SYSTEM = (
    "You author blameless incident postmortems. Use the 5-whys technique. Stop"
    " when the answer becomes 'a systemic, organisational, or cultural cause'."
    " Never name individuals; refer to roles."
)


def build_postmortem_graph():
    llm = get_llm(fast=False)
    MAX_DEPTH = 5

    async def root(state: GraphState) -> GraphState:
        ai = state["input"]
        prompt = (
            f"Incident transcript:\n{ai.get('transcript', ai.get('summary',''))[:5000]}\n\n"
            "Identify the immediate trigger of this incident. Reply JSON: { trigger: string }"
        )
        msg = await llm.ainvoke([SystemMessage(content=POSTMORTEM_SYSTEM), HumanMessage(content=prompt)])
        return {**state, "scratch": {"chain": [_extract_json(msg.content or "").get("trigger", "")]}}

    async def why(state: GraphState) -> GraphState:
        chain = state["scratch"]["chain"]
        if len(chain) >= MAX_DEPTH:
            return state
        last = chain[-1]
        prompt = (
            f"Cause: {last}\nWhy did that happen? Reply JSON: "
            "{ cause: string, systemic: bool }"
        )
        msg = await llm.ainvoke([SystemMessage(content=POSTMORTEM_SYSTEM), HumanMessage(content=prompt)])
        parsed = _extract_json(msg.content or "")
        chain.append(parsed.get("cause", ""))
        return {**state, "scratch": {**state["scratch"], "chain": chain, "systemic": bool(parsed.get("systemic"))}}

    async def actions(state: GraphState) -> GraphState:
        chain = state["scratch"]["chain"]
        prompt = (
            "5-whys chain:\n" + "\n".join(f"{i+1}. {c}" for i, c in enumerate(chain)) +
            "\n\nPropose 3-5 action items (preventive, detective, corrective). Reply JSON: "
            "{ action_items: [{title, kind, owner_role, eta_days}] }"
        )
        msg = await llm.ainvoke([SystemMessage(content=POSTMORTEM_SYSTEM), HumanMessage(content=prompt)])
        parsed = _extract_json(msg.content or "")
        artifact = {"type": "postmortem", "chain": chain, "action_items": parsed.get("action_items", [])}
        return {**state, "result": {"status": "ok", "artifacts": [artifact], "notes": "5-whys complete", "trace": []}}

    g: StateGraph = StateGraph(dict)
    g.add_node("root", root)
    for i in range(MAX_DEPTH - 1):
        g.add_node(f"why_{i}", why)
    g.add_node("actions", actions)
    g.set_entry_point("root")
    prev = "root"
    for i in range(MAX_DEPTH - 1):
        g.add_edge(prev, f"why_{i}")
        prev = f"why_{i}"
    g.add_edge(prev, "actions")
    g.add_edge("actions", END)
    return g.compile()


SPECIAL_GRAPHS = {
    "deal-stage-advancer": build_deal_coach_graph,
    "sales-call-coach": build_deal_coach_graph,
    "hiring-loop-scorer": build_hiring_loop_graph,
    "incident-postmortem": build_postmortem_graph,
    "lost-deal-postmortem": build_postmortem_graph,
}


def build_standup_special():
    return build_standup_graph()


# Slugs that drive a 1-on-1 / standup style flow.
SPECIAL_GRAPHS["one-on-one-followup"] = build_standup_graph

# ---------------------------------------------------------------------------
# RFP Responder: multi-pass refinement with citation grounding.
#   draft  → cite  → tighten  → END
# Each pass tightens language and ensures every claim has a backing source.
# ---------------------------------------------------------------------------

RFP_DRAFT_SYSTEM = (
    "You are an enterprise sales engineer answering a customer RFP. Each answer"
    " must be precise, free of marketing fluff, and grounded in product"
    " documentation. Never invent capabilities."
)


def build_rfp_responder_graph():
    llm_smart = get_llm(fast=False)
    llm_fast = get_llm(fast=True)

    async def draft(state: GraphState) -> GraphState:
        ai = state["input"]
        question = ai.get("question") or ai.get("text") or ""
        kb = ai.get("knowledge_snippets") or []
        snippets = "\n\n".join(f"[{i}] {s}" for i, s in enumerate(kb[:8]))
        msg = await llm_smart.ainvoke([
            SystemMessage(content=RFP_DRAFT_SYSTEM),
            HumanMessage(content=(
                f"RFP question:\n{question}\n\n"
                f"Approved KB snippets:\n{snippets}\n\n"
                "Return JSON: { \"answer\": str, \"citations\": [int] }"
            )),
        ])
        state.setdefault("scratch", {})["draft"] = _extract_json(msg.content)
        return state

    async def cite_check(state: GraphState) -> GraphState:
        draft = state["scratch"]["draft"]
        msg = await llm_fast.ainvoke([
            SystemMessage(content="You verify that every factual claim in an RFP answer is supported by the cited snippets. Flag unsupported claims."),
            HumanMessage(content=(
                f"Answer:\n{draft.get('answer', '')}\n\n"
                f"Cited indexes: {draft.get('citations', [])}\n\n"
                "Return JSON: { \"unsupported_claims\": [str], \"missing_citations\": [str] }"
            )),
        ])
        state["scratch"]["audit"] = _extract_json(msg.content)
        return state

    async def tighten(state: GraphState) -> GraphState:
        draft = state["scratch"]["draft"]
        audit = state["scratch"].get("audit", {})
        msg = await llm_smart.ainvoke([
            SystemMessage(content="Rewrite the RFP answer removing any unsupported claim. Keep it under 180 words. Return plain prose only."),
            HumanMessage(content=(
                f"Original:\n{draft.get('answer', '')}\n\n"
                f"Unsupported: {audit.get('unsupported_claims', [])}"
            )),
        ])
        state["output"] = {
            "answer": msg.content.strip(),
            "citations": draft.get("citations", []),
            "unsupported_removed": audit.get("unsupported_claims", []),
        }
        return state

    g = StateGraph(GraphState)
    g.add_node("draft", draft)
    g.add_node("cite", cite_check)
    g.add_node("tighten", tighten)
    g.set_entry_point("draft")
    g.add_edge("draft", "cite")
    g.add_edge("cite", "tighten")
    g.add_edge("tighten", END)
    return g.compile()


# ---------------------------------------------------------------------------
# Competitor battlecard: extract competitor mentions → fetch positioning →
# render side-by-side comparison with talk-tracks.
# ---------------------------------------------------------------------------


def build_battlecard_graph():
    llm_smart = get_llm(fast=False)

    async def extract(state: GraphState) -> GraphState:
        ai = state["input"]
        msg = await llm_smart.ainvoke([
            SystemMessage(content="Extract competitor names mentioned in this sales call. Return strict JSON."),
            HumanMessage(content=(
                f"Transcript:\n{(ai.get('transcript') or ai.get('summary') or '')[:6000]}\n\n"
                "Return JSON: { \"competitors\": [{\"name\": str, \"context\": str}] }"
            )),
        ])
        state.setdefault("scratch", {})["mentions"] = _extract_json(msg.content)
        return state

    async def render(state: GraphState) -> GraphState:
        mentions = state["scratch"].get("mentions", {}).get("competitors", [])
        ai = state["input"]
        product = ai.get("product_name", "our product")
        msg = await llm_smart.ainvoke([
            SystemMessage(content=(
                "You produce concise, factual battlecards. For each competitor, output:\n"
                "- one-line positioning\n"
                "- three differentiators (why we win)\n"
                "- two losing scenarios (when they win)\n"
                "- a 25-word talk-track the AE can use verbatim.\n"
                "Be honest about losing scenarios. Do not invent features."
            )),
            HumanMessage(content=(
                f"Our product: {product}\n"
                f"Competitors mentioned: {json.dumps(mentions)}\n\n"
                "Return JSON: { \"cards\": [{name, positioning, win_reasons:[str], lose_reasons:[str], talk_track}] }"
            )),
        ])
        state["output"] = _extract_json(msg.content)
        return state

    g = StateGraph(GraphState)
    g.add_node("extract", extract)
    g.add_node("render", render)
    g.set_entry_point("extract")
    g.add_edge("extract", "render")
    g.add_edge("render", END)
    return g.compile()


SPECIAL_GRAPHS["rfp-responder"] = build_rfp_responder_graph
SPECIAL_GRAPHS["competitor-battlecard"] = build_battlecard_graph
