from thinksync_agents.registry import REGISTRY, by_slug


def test_registry_count() -> None:
    assert len(REGISTRY) >= 60


def test_unique_slugs() -> None:
    slugs = [a.slug for a in REGISTRY]
    assert len(slugs) == len(set(slugs))


def test_lookup() -> None:
    assert by_slug("jira-ticket-creator") is not None
    assert by_slug("does-not-exist") is None
