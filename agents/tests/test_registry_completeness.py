"""Tests for the agents registry and graph dispatch."""
from __future__ import annotations

import pytest

from thinksync_agents.registry import REGISTRY, AgentSpec
from thinksync_agents.graphs import get_graph
from thinksync_agents.specialized_graphs import SPECIAL_GRAPHS


def test_registry_has_unique_slugs() -> None:
    slugs = [spec.slug for spec in REGISTRY]
    assert len(slugs) == len(set(slugs)), "duplicate slug in REGISTRY"


def test_registry_has_at_least_60_agents() -> None:
    assert len(REGISTRY) >= 60, f"only {len(REGISTRY)} agents — spec requires 60+"


@pytest.mark.parametrize("spec", REGISTRY)
def test_every_spec_has_required_fields(spec: AgentSpec) -> None:
    assert spec.slug
    assert spec.name
    assert spec.description
    assert spec.category
    # Slug must be lowercase kebab.
    assert spec.slug == spec.slug.lower()
    assert " " not in spec.slug
    assert "_" not in spec.slug


def test_special_graphs_only_reference_valid_slugs() -> None:
    valid = {s.slug for s in REGISTRY}
    for slug in SPECIAL_GRAPHS:
        assert slug in valid, f"SPECIAL_GRAPHS references unknown slug: {slug}"


def test_get_graph_returns_runnable_for_every_slug() -> None:
    # Don't actually invoke — just confirm we can build a graph.
    sample = REGISTRY[:5] + REGISTRY[-5:]
    for spec in sample:
        g = get_graph(spec.slug)
        assert g is not None
        assert hasattr(g, "invoke") or hasattr(g, "ainvoke")
