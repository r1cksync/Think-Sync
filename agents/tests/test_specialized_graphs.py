"""Tests for specialized LangGraph builders.

These focus on the *builder* surface (not LLM behaviour): every builder must
return a compiled graph object with an ``invoke`` method.
"""
from __future__ import annotations

from thinksync_agents.specialized_graphs import (
    SPECIAL_GRAPHS,
    build_deal_coach_graph,
    build_hiring_loop_graph,
    build_postmortem_graph,
    build_standup_graph,
)


def test_special_graphs_dict_covers_expected_slugs() -> None:
    expected = {
        "deal-stage-advancer",
        "sales-call-coach",
        "hiring-loop-scorer",
        "incident-postmortem",
        "lost-deal-postmortem",
        "one-on-one-followup",
    }
    assert expected.issubset(set(SPECIAL_GRAPHS.keys()))


def test_each_slug_resolves_to_a_callable_builder() -> None:
    for slug, builder in SPECIAL_GRAPHS.items():
        assert callable(builder), f"{slug} maps to non-callable"


def test_builders_return_compiled_graphs() -> None:
    for builder in (
        build_deal_coach_graph,
        build_hiring_loop_graph,
        build_postmortem_graph,
        build_standup_graph,
    ):
        graph = builder()
        # Compiled LangGraph objects expose .invoke / .ainvoke.
        assert hasattr(graph, "invoke") or hasattr(graph, "ainvoke"), (
            f"{builder.__name__} did not return a compiled graph"
        )


def test_get_graph_dispatches_to_special() -> None:
    from thinksync_agents.graphs import get_graph

    g = get_graph("hiring-loop-scorer")
    assert g is not None
    assert hasattr(g, "invoke") or hasattr(g, "ainvoke")
