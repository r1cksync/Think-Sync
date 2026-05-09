from __future__ import annotations

import asyncio
import json
import logging
from typing import Any

import boto3
import structlog
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from .config import settings
from .graphs import get_graph
from .registry import REGISTRY, by_slug

logging.basicConfig(level=settings.log_level)
log = structlog.get_logger()

app = FastAPI(title="ThinkSync Agents", version="0.1.0")


class RunRequest(BaseModel):
    agent_slug: str
    meeting_id: str
    org_id: str
    payload: dict[str, Any]


class RunResponse(BaseModel):
    status: str
    artifacts: list[dict[str, Any]]
    notes: str


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": settings.service_name}


@app.get("/agents/list")
def list_agents() -> dict[str, Any]:
    return {
        "agents": [
            {
                "slug": a.slug, "name": a.name, "category": a.category,
                "description": a.description, "triggers": list(a.triggers),
                "required_integrations": list(a.required_integrations),
                "default_enabled": a.default_enabled,
            }
            for a in REGISTRY
        ]
    }


@app.post("/agents/run", response_model=RunResponse)
async def run_agent(req: RunRequest) -> RunResponse:
    spec = by_slug(req.agent_slug)
    if not spec:
        raise HTTPException(status_code=404, detail=f"unknown agent {req.agent_slug}")
    graph = get_graph(req.agent_slug)
    state = {"input": {**req.payload, "agent_slug": req.agent_slug, "meeting_id": req.meeting_id, "org_id": req.org_id}}
    try:
        out = await graph.ainvoke(state)
    except Exception as e:
        log.error("agent_run_failed", agent=req.agent_slug, error=str(e))
        raise HTTPException(status_code=500, detail=str(e))
    result = out.get("result", {"status": "ok", "artifacts": [], "notes": ""})
    return RunResponse(**result)


async def consume_queue() -> None:
    if not settings.agent_queue_url:
        log.info("no agent_queue_url; skipping consumer")
        return
    sqs = boto3.client("sqs", region_name=settings.aws_region)
    while True:
        try:
            resp = sqs.receive_message(QueueUrl=settings.agent_queue_url, MaxNumberOfMessages=5, WaitTimeSeconds=20)
            for m in resp.get("Messages", []):
                body = json.loads(m["Body"])
                req = RunRequest(**body)
                try:
                    await run_agent(req)
                except Exception:
                    log.exception("queue_run_failed")
                sqs.delete_message(QueueUrl=settings.agent_queue_url, ReceiptHandle=m["ReceiptHandle"])
        except Exception:
            log.exception("queue_loop_error")
            await asyncio.sleep(5)


@app.on_event("startup")
async def _startup() -> None:
    asyncio.create_task(consume_queue())
