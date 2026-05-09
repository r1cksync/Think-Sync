"""Integration tool clients used by output adapters.

Every function takes a `token` dict (resolved by the backend from Secrets
Manager and forwarded inside the SQS payload) and a small set of typed args.
Callers handle dry-run / no-token paths above this layer.
"""
from __future__ import annotations

import json
from datetime import datetime
from typing import Any
import httpx
from atlassian import Jira
from slack_sdk.web.async_client import AsyncWebClient


# ---------------------------------------------------------------------------
# JIRA / Linear / Asana / ClickUp / Monday / Trello
# ---------------------------------------------------------------------------
async def jira_create_issue(token: dict[str, Any], project: str, summary: str, description: str,
                             issuetype: str = "Task", labels: list[str] | None = None,
                             story_points: float | None = None) -> dict[str, Any]:
    j = Jira(url=token["site_url"], username=token["email"], password=token["api_token"], cloud=True)
    fields: dict[str, Any] = {
        "project": {"key": project},
        "summary": summary[:240],
        "description": description,
        "issuetype": {"name": issuetype},
    }
    if labels:
        fields["labels"] = labels
    if story_points is not None:
        fields["customfield_10016"] = story_points
    issue = j.issue_create(fields=fields)
    return {"type": "jira_issue", "key": issue["key"], "url": f"{token['site_url']}/browse/{issue['key']}"}


async def linear_create_issue(token: dict[str, Any], team_id: str, title: str, description: str,
                               priority: int = 0, labels: list[str] | None = None) -> dict[str, Any]:
    query = """mutation IssueCreate($input: IssueCreateInput!) {
      issueCreate(input: $input) { success issue { id identifier url } }
    }"""
    inp: dict[str, Any] = {"teamId": team_id, "title": title, "description": description, "priority": priority}
    if labels:
        inp["labelIds"] = labels
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post(
            "https://api.linear.app/graphql",
            headers={"Authorization": token["api_key"], "Content-Type": "application/json"},
            content=json.dumps({"query": query, "variables": {"input": inp}}),
        )
        r.raise_for_status()
        data = r.json()["data"]["issueCreate"]["issue"]
        return {"type": "linear_issue", "id": data["identifier"], "url": data["url"]}


async def asana_create_task(token: dict[str, Any], project_id: str, name: str, notes: str,
                             due_on: str | None = None) -> dict[str, Any]:
    payload: dict[str, Any] = {"data": {"name": name, "notes": notes, "projects": [project_id]}}
    if due_on:
        payload["data"]["due_on"] = due_on
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post(
            "https://app.asana.com/api/1.0/tasks",
            headers={"Authorization": f"Bearer {token['access_token']}", "Content-Type": "application/json"},
            content=json.dumps(payload),
        )
        r.raise_for_status()
        d = r.json()["data"]
        return {"type": "asana_task", "id": d["gid"], "url": f"https://app.asana.com/0/{project_id}/{d['gid']}"}


async def clickup_create_task(token: dict[str, Any], list_id: str, name: str, description: str,
                               priority: int = 3) -> dict[str, Any]:
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post(
            f"https://api.clickup.com/api/v2/list/{list_id}/task",
            headers={"Authorization": token["access_token"], "Content-Type": "application/json"},
            content=json.dumps({"name": name, "description": description, "priority": priority}),
        )
        r.raise_for_status()
        d = r.json()
        return {"type": "clickup_task", "id": d["id"], "url": d["url"]}


async def monday_create_item(token: dict[str, Any], board_id: str, name: str,
                              column_values: dict[str, Any] | None = None) -> dict[str, Any]:
    query = """mutation ($boardId: ID!, $name: String!, $values: JSON) {
      create_item(board_id: $boardId, item_name: $name, column_values: $values) { id }
    }"""
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post(
            "https://api.monday.com/v2",
            headers={"Authorization": token["access_token"], "Content-Type": "application/json"},
            content=json.dumps({
                "query": query,
                "variables": {"boardId": board_id, "name": name, "values": json.dumps(column_values or {})},
            }),
        )
        r.raise_for_status()
        d = r.json()["data"]["create_item"]
        return {"type": "monday_item", "id": d["id"]}


async def trello_create_card(token: dict[str, Any], list_id: str, name: str, desc: str,
                              due: str | None = None) -> dict[str, Any]:
    params: dict[str, Any] = {"key": token["api_key"], "token": token["api_token"], "idList": list_id, "name": name, "desc": desc}
    if due:
        params["due"] = due
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post("https://api.trello.com/1/cards", params=params)
        r.raise_for_status()
        d = r.json()
        return {"type": "trello_card", "id": d["id"], "url": d["shortUrl"]}


# ---------------------------------------------------------------------------
# Communications
# ---------------------------------------------------------------------------
async def slack_post_message(token: dict[str, Any], channel: str, text: str,
                              blocks: list | None = None) -> dict[str, Any]:
    client = AsyncWebClient(token=token["bot_token"])
    res = await client.chat_postMessage(channel=channel, text=text, blocks=blocks)
    return {"type": "slack_message", "ts": res["ts"], "channel": res["channel"]}


async def teams_post_card(_token: dict[str, Any], webhook_url: str, card: dict[str, Any]) -> dict[str, Any]:
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post(webhook_url, json={"type": "message", "attachments": [
            {"contentType": "application/vnd.microsoft.card.adaptive", "content": card},
        ]})
        r.raise_for_status()
        return {"type": "teams_card", "status": r.status_code}


async def email_send(token: dict[str, Any], to: list[str], subject: str, html: str) -> dict[str, Any]:
    base = token["backend_internal_url"]
    secret = token["backend_internal_secret"]
    async with httpx.AsyncClient(timeout=15) as c:
        r = await c.post(f"{base}/internal/email", json={"to": to, "subject": subject, "html": html},
                         headers={"X-Internal-Secret": secret})
        r.raise_for_status()
        return r.json()


# ---------------------------------------------------------------------------
# CRM
# ---------------------------------------------------------------------------
async def salesforce_create_task(token: dict[str, Any], subject: str, comments: str,
                                   what_id: str | None = None, who_id: str | None = None) -> dict[str, Any]:
    base = token["instance_url"]
    payload: dict[str, Any] = {"Subject": subject, "Description": comments, "Status": "Completed"}
    if what_id:
        payload["WhatId"] = what_id
    if who_id:
        payload["WhoId"] = who_id
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post(
            f"{base}/services/data/v60.0/sobjects/Task",
            headers={"Authorization": f"Bearer {token['access_token']}", "Content-Type": "application/json"},
            content=json.dumps(payload),
        )
        r.raise_for_status()
        d = r.json()
        return {"type": "salesforce_task", "id": d["id"], "url": f"{base}/lightning/r/Task/{d['id']}/view"}


async def hubspot_log_engagement(token: dict[str, Any], owner_id: str, body: str,
                                   contact_ids: list[str] | None = None) -> dict[str, Any]:
    payload = {
        "engagement": {"active": True, "ownerId": owner_id, "type": "MEETING",
                       "timestamp": int(datetime.utcnow().timestamp() * 1000)},
        "associations": {"contactIds": contact_ids or []},
        "metadata": {"body": body[:65000]},
    }
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post(
            "https://api.hubapi.com/engagements/v1/engagements",
            headers={"Authorization": f"Bearer {token['access_token']}", "Content-Type": "application/json"},
            content=json.dumps(payload),
        )
        r.raise_for_status()
        d = r.json()
        return {"type": "hubspot_engagement", "id": d["engagement"]["id"]}


# ---------------------------------------------------------------------------
# Engineering
# ---------------------------------------------------------------------------
async def github_create_issue(token: dict[str, Any], repo: str, title: str, body: str,
                                labels: list[str] | None = None) -> dict[str, Any]:
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post(
            f"https://api.github.com/repos/{repo}/issues",
            headers={"Authorization": f"Bearer {token['access_token']}", "Accept": "application/vnd.github+json"},
            content=json.dumps({"title": title, "body": body, "labels": labels or []}),
        )
        r.raise_for_status()
        d = r.json()
        return {"type": "github_issue", "number": d["number"], "url": d["html_url"]}


async def gitlab_create_issue(token: dict[str, Any], project_id: str, title: str, description: str,
                                labels: list[str] | None = None) -> dict[str, Any]:
    base = token.get("base_url", "https://gitlab.com")
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post(
            f"{base}/api/v4/projects/{project_id}/issues",
            headers={"PRIVATE-TOKEN": token["access_token"]},
            data={"title": title, "description": description, "labels": ",".join(labels or [])},
        )
        r.raise_for_status()
        d = r.json()
        return {"type": "gitlab_issue", "iid": d["iid"], "url": d["web_url"]}


# ---------------------------------------------------------------------------
# Knowledge
# ---------------------------------------------------------------------------
def _notion_blocks(markdown: str) -> list[dict[str, Any]]:
    blocks: list[dict[str, Any]] = []
    for line in markdown.splitlines():
        line = line.rstrip()
        if not line:
            continue
        if line.startswith("# "):
            blocks.append({"object": "block", "type": "heading_1",
                           "heading_1": {"rich_text": [{"type": "text", "text": {"content": line[2:][:1990]}}]}})
        elif line.startswith("## "):
            blocks.append({"object": "block", "type": "heading_2",
                           "heading_2": {"rich_text": [{"type": "text", "text": {"content": line[3:][:1990]}}]}})
        elif line.startswith(("- ", "* ")):
            blocks.append({"object": "block", "type": "bulleted_list_item",
                           "bulleted_list_item": {"rich_text": [{"type": "text", "text": {"content": line[2:][:1990]}}]}})
        else:
            blocks.append({"object": "block", "type": "paragraph",
                           "paragraph": {"rich_text": [{"type": "text", "text": {"content": line[:1990]}}]}})
        if len(blocks) >= 90:
            break
    return blocks


async def notion_create_page(token: dict[str, Any], parent_db: str, title: str, content: str) -> dict[str, Any]:
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post(
            "https://api.notion.com/v1/pages",
            headers={
                "Authorization": f"Bearer {token['access_token']}",
                "Notion-Version": "2022-06-28",
                "Content-Type": "application/json",
            },
            content=json.dumps({
                "parent": {"database_id": parent_db},
                "properties": {"Name": {"title": [{"text": {"content": title[:200]}}]}},
                "children": _notion_blocks(content),
            }),
        )
        r.raise_for_status()
        d = r.json()
        return {"type": "notion_page", "id": d["id"], "url": d["url"]}


async def confluence_create_page(token: dict[str, Any], space_key: str, title: str,
                                   markdown: str) -> dict[str, Any]:
    storage = "<p>" + markdown.replace("\n\n", "</p><p>").replace("\n", "<br/>") + "</p>"
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post(
            f"{token['site_url']}/wiki/rest/api/content",
            auth=(token["email"], token["api_token"]),
            headers={"Content-Type": "application/json"},
            content=json.dumps({
                "type": "page", "title": title, "space": {"key": space_key},
                "body": {"storage": {"value": storage, "representation": "storage"}},
            }),
        )
        r.raise_for_status()
        d = r.json()
        return {"type": "confluence_page", "id": d["id"], "url": f"{token['site_url']}/wiki{d['_links']['webui']}"}


# ---------------------------------------------------------------------------
# Support
# ---------------------------------------------------------------------------
async def zendesk_create_ticket(token: dict[str, Any], subject: str, body: str,
                                  priority: str = "normal") -> dict[str, Any]:
    base = token["subdomain_url"]
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post(
            f"{base}/api/v2/tickets.json",
            auth=(f"{token['email']}/token", token["api_token"]),
            headers={"Content-Type": "application/json"},
            content=json.dumps({"ticket": {"subject": subject, "comment": {"body": body}, "priority": priority}}),
        )
        r.raise_for_status()
        d = r.json()["ticket"]
        return {"type": "zendesk_ticket", "id": d["id"], "url": f"{base}/agent/tickets/{d['id']}"}


async def intercom_create_conversation(token: dict[str, Any], user_id: str, body: str) -> dict[str, Any]:
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post(
            "https://api.intercom.io/conversations",
            headers={"Authorization": f"Bearer {token['access_token']}", "Content-Type": "application/json",
                     "Intercom-Version": "2.11"},
            content=json.dumps({"from": {"type": "user", "id": user_id}, "body": body}),
        )
        r.raise_for_status()
        d = r.json()
        return {"type": "intercom_conversation", "id": d["id"]}


async def freshdesk_create_ticket(token: dict[str, Any], subject: str, description: str,
                                    email: str, priority: int = 2) -> dict[str, Any]:
    base = token["domain"]
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post(
            f"{base}/api/v2/tickets",
            auth=(token["api_key"], "X"),
            headers={"Content-Type": "application/json"},
            content=json.dumps({"subject": subject, "description": description, "email": email,
                                "priority": priority, "status": 2}),
        )
        r.raise_for_status()
        d = r.json()
        return {"type": "freshdesk_ticket", "id": d["id"], "url": f"{base}/a/tickets/{d['id']}"}
