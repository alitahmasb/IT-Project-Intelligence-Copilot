"""
Standalone HTTP/FastAPI wrapper for Python AI Services (ADR-004).
Used when deploying the .NET Core API Gateway alongside an independent Python AI service.
"""

from fastapi import FastAPI
from pydantic import BaseModel
from typing import Any
from llm_tools import (
    analyze_meeting,
    build_knowledge_graph,
    detect_contradictions_and_risks,
    hash_and_chunk,
)

app = FastAPI(title="Enterprise IT Project Intelligence — Python LLM Tools", version="1.0.0")


class ToolPayload(BaseModel):
    data: dict[str, Any]


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "python-llm-tools"}


@app.post("/tools/hash-and-chunk")
def tool_hash_and_chunk(req: ToolPayload) -> dict[str, Any]:
    return hash_and_chunk(req.data)


@app.post("/tools/analyze-meeting")
def tool_analyze_meeting(req: ToolPayload) -> dict[str, Any]:
    return analyze_meeting(req.data)


@app.post("/tools/detect-risks")
def tool_detect_risks(req: ToolPayload) -> dict[str, Any]:
    return detect_contradictions_and_risks(req.data)


@app.post("/tools/knowledge-graph")
def tool_knowledge_graph(req: ToolPayload) -> dict[str, Any]:
    return build_knowledge_graph(req.data)
