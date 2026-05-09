from __future__ import annotations

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    aws_region: str = "us-east-1"
    bedrock_model_id: str = "anthropic.claude-3-5-sonnet-20240620-v1:0"
    bedrock_fast_model_id: str = "anthropic.claude-3-haiku-20240307-v1:0"
    agent_queue_url: str = ""
    agent_results_queue_url: str = ""
    redis_url: str = "redis://localhost:6379/0"
    documentdb_uri: str = "mongodb://localhost:27017/thinksync"
    postgres_url: str = "postgresql+psycopg://thinksync:thinksync@localhost:5432/thinksync"
    secrets_manager_prefix: str = "thinksync/integrations/"
    log_level: str = "INFO"
    service_name: str = "thinksync-agents"
    port: int = 8081

    model_config = SettingsConfigDict(env_file=".env", env_prefix="THINKSYNC_", extra="ignore")


settings = Settings()
