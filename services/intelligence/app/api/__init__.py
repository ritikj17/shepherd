from uuid import UUID
import asyncio
import logging
import os
from fastapi import APIRouter, HTTPException, Depends
from ..schemas.analyze import AnalyzeRequest
from ..schemas.analyze_response import AnalyzeResponse
from ..schemas.classify import ClassificationResult
from ..schemas.classify_request import ClassifyRequest
from ..schemas.classify_response import ClassifyResponse
from ..schemas.graph import GraphResponse, GraphContext
from ..ocr.ocr import perform_ocr
from ..classifiers.deterministic import classify_text
from ..classifiers.gemini_classifier import classify_with_gemini
from ..graph.builder import build_incident_graph
from ..risk.compute import compute_risk
from ..dependencies import verify_service_token

router = APIRouter()

# All endpoints require server‑to‑server authentication
auth_dep = Depends(verify_service_token)

@router.get("/health", dependencies=[auth_dep])
async def health():
    return {"status": "ok", "service": "intelligence-api"}

@router.post("/analyze", response_model=AnalyzeResponse, dependencies=[auth_dep])
async def analyze(request: AnalyzeRequest):
    # Process OCR for each evidence item
    ocr_results = []
    if len(request.evidence) > int(os.getenv("MAX_OCR_ITEMS", "10")):
        raise HTTPException(413, detail="Too many evidence items")
    external_text = request.allow_external_ai and os.getenv("ALLOW_EXTERNAL_AI", "").lower() == "true"
    external_images = request.allow_external_image_ai and os.getenv("ALLOW_EXTERNAL_IMAGE_AI", "").lower() == "true"
    if external_text or external_images:
        logging.getLogger("shepherd.audit").info("external_ai_authorized incident=%s text=%s image=%s",
                                                request.incident_id, external_text, external_images)
    for ev in request.evidence:
        try:
            ocr_res = await asyncio.to_thread(perform_ocr, ev.mime_type, ev.content_base64, external_images)
        except Exception as exc:
            raise HTTPException(
                status_code=400,
                detail={"error": {"code": "OCR_ERROR", "message": str(exc), "details": {}}}
            )
        ocr_results.append(ocr_res)
    # Concatenate all extracted text from successful OCRs
    combined_text = " ".join([r.get("extracted_text", "") for r in ocr_results if r.get("status") == "completed"]).strip()
    # Combine user-provided incident description with OCR text for classification
    desc = (request.description or "").strip()
    text_to_classify = f"{desc} {combined_text}".strip()

    # Try Gemini AI classification first
    gemini_res = await asyncio.to_thread(classify_with_gemini, text_to_classify) if external_text and text_to_classify else None
    if gemini_res:
        classification, gemini_factors, limitations = gemini_res
    else:
        classification = classify_text(text_to_classify)
        gemini_factors = {}
        limitations = [
            "AI-assisted classification is informational and should not be treated as a definitive legal verdict.",
            "Assessments reflect reported details and cannot verify uncorroborated statements."
        ]

    # Compute risk factors based on description, OCR, classification, evidence count, and Gemini factors
    risk = compute_risk(request.description, request.evidence, ocr_results, classification, gemini_factors=gemini_factors)
    # Use first OCR result as contract‑required top‑level OCR field
    ocr_field = ocr_results[0] if ocr_results else {"status": "not_applicable", "text_available": False}
    return AnalyzeResponse(
        incident_id=request.incident_id,
        classification=classification,
        indicators=classification.indicators,
        ocr=ocr_field,
        risk=risk,
        limitations=limitations
    )

@router.post("/classify-text", response_model=ClassifyResponse, dependencies=[auth_dep])
async def classify_endpoint(req: ClassifyRequest):
    result = classify_text(req.text)
    return ClassifyResponse(**result.dict())

@router.get("/graph/{incident_id}", response_model=GraphResponse, dependencies=[auth_dep])
async def get_graph(incident_id: UUID):
    return GraphResponse(incident_id=incident_id, nodes=[{"id":str(incident_id)}])


@router.post("/graph/{incident_id}", response_model=GraphResponse, dependencies=[auth_dep])
async def compute_graph(incident_id: UUID, context: GraphContext):
    graph = build_incident_graph([row.model_dump(mode="json") for row in context.incidents])
    edges = [e for e in graph["edges"] if str(incident_id) in (e["source"], e["target"])]
    involved = {str(incident_id), *(e[key] for e in edges for key in ("source","target"))}
    return GraphResponse(incident_id=incident_id, nodes=[n for n in graph["nodes"] if n["id"] in involved], edges=edges)
