"""
Standalone HTTP/FastAPI wrapper for Python AI & Document OCR Services (ADR-004, ADR-012).
Exposes versioned endpoints with internal service token validation (AI-005).
"""

from __future__ import annotations

import hmac
import os
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel

from llm_tools import (
    analyze_meeting,
    build_knowledge_graph,
    detect_contradictions_and_risks,
    hash_and_chunk,
)
from ocr.pdf_ocr_hybrid import (
    VERSION as OCR_VERSION,
    extract_pdf_with_report,
    get_ocr_engine_profile,
)

app = FastAPI(
    title="Enterprise IT Project Intelligence — Python AI & Hybrid OCR Service",
    version="1.1.0",
)

INTERNAL_SERVICE_TOKEN = os.environ.get("PYTHON_SERVICE_TOKEN", "").strip()


def require_internal_service_token(
    x_internal_service_token: str | None = Header(default=None),
) -> None:
    """Fail-closed internal token gate when PYTHON_SERVICE_TOKEN is configured."""
    if not INTERNAL_SERVICE_TOKEN:
        return
    if not x_internal_service_token or not hmac.compare_digest(
        x_internal_service_token, INTERNAL_SERVICE_TOKEN
    ):
        raise HTTPException(status_code=401, detail="Invalid internal service token.")


class ToolPayload(BaseModel):
    data: dict[str, Any]


class OcrExtractRequest(BaseModel):
    pdf_path: str
    mode: str = "auto"
    lang: str = "fas+ara+eng"
    dpi: int = 300
    date_format: str = "ymd"
    no_letter_struct: bool = False


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "python-ai-ocr-service",
        "ocr_version": OCR_VERSION,
    }


@app.get("/api/v1/tools/ocr/profile", dependencies=[Depends(require_internal_service_token)])
def tool_ocr_profile() -> dict[str, Any]:
    return get_ocr_engine_profile()


@app.post("/api/v1/tools/ocr/extract", dependencies=[Depends(require_internal_service_token)])
def tool_ocr_extract(req: OcrExtractRequest) -> dict[str, Any]:
    if req.mode not in ("auto", "full", "off"):
        raise HTTPException(status_code=400, detail="mode must be auto, full, or off.")
    try:
        return extract_pdf_with_report(
            pdf_path=req.pdf_path,
            mode=req.mode,
            lang=req.lang,
            dpi=req.dpi,
            date_format=req.date_format,
            no_letter_struct=req.no_letter_struct,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.post("/api/v1/tools/hash-and-chunk", dependencies=[Depends(require_internal_service_token)])
@app.post("/tools/hash-and-chunk", dependencies=[Depends(require_internal_service_token)])
def tool_hash_and_chunk(req: ToolPayload) -> dict[str, Any]:
    return hash_and_chunk(req.data)


@app.post("/api/v1/tools/analyze-meeting", dependencies=[Depends(require_internal_service_token)])
@app.post("/tools/analyze-meeting", dependencies=[Depends(require_internal_service_token)])
def tool_analyze_meeting(req: ToolPayload) -> dict[str, Any]:
    return analyze_meeting(req.data)


@app.post("/api/v1/tools/detect-risks", dependencies=[Depends(require_internal_service_token)])
@app.post("/tools/detect-risks", dependencies=[Depends(require_internal_service_token)])
def tool_detect_risks(req: ToolPayload) -> dict[str, Any]:
    return detect_contradictions_and_risks(req.data)


@app.post("/api/v1/tools/knowledge-graph", dependencies=[Depends(require_internal_service_token)])
@app.post("/tools/knowledge-graph", dependencies=[Depends(require_internal_service_token)])
def tool_knowledge_graph(req: ToolPayload) -> dict[str, Any]:
    return build_knowledge_graph(req.data)
