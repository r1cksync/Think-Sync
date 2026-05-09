"""Bedrock LLM wrapper used by every LangGraph agent."""
from __future__ import annotations

from functools import lru_cache
from langchain_aws import ChatBedrockConverse
from .config import settings


@lru_cache(maxsize=4)
def get_llm(fast: bool = False) -> ChatBedrockConverse:
    return ChatBedrockConverse(
        model=settings.bedrock_fast_model_id if fast else settings.bedrock_model_id,
        region_name=settings.aws_region,
        temperature=0.2,
        max_tokens=4096,
    )
