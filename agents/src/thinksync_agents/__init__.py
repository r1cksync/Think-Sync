"""ThinkSync agent orchestrator service.

A FastAPI app that:
  * exposes /agents/run for the backend to invoke a single agent run,
  * exposes /agents/list returning the registry mirroring shared/constants/agents.ts,
  * subscribes to the agent-runs SQS queue and executes LangGraph workflows,
  * persists every reasoning step to DocumentDB (`agent_traces` collection).

Each agent is a LangGraph StateGraph with its own state, tools, and edges.
The graph is built lazily and cached per-agent.
"""

__version__ = "0.1.0"
