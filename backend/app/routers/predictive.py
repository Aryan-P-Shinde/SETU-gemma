"""
predictive.py — Predictive NeedCard endpoints (Step 5B).

POST /predictive/run          — trigger a predictive job for a region
GET  /predictive/runs         — list recent job runs (stored in Firestore)
GET  /needcards?source=predictive — existing needcards router handles this already

The manual trigger is what the Command Centre "Scan for emerging needs" button calls.
The same endpoint is called by Cloud Scheduler for automated runs (no auth needed
from Scheduler since it calls via Cloud Run service account — add token auth for prod).
"""

import logging
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.services.predictive_service import run_predictive_job

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/predictive", tags=["predictive"])

COL_PREDICTIVE_RUNS = "predictive_runs"


# ── Request / response models ─────────────────────────────────────────────────

class PredictiveRunRequest(BaseModel):
    region: str = Field(
        min_length=2, max_length=100,
        description="Geographic region to scan, e.g. 'Mumbai', 'Assam', 'Dharavi'",
        examples=["Mumbai", "Assam", "Chennai"]
    )
    min_confidence: float = Field(
        default=0.35, ge=0.0, le=1.0,
        description="Minimum prediction_confidence to create a NeedCard (default 0.35)"
    )
    max_articles: int = Field(
        default=25, ge=5, le=50,
        description="Max news articles to feed Gemma 4 per run"
    )
    dry_run: bool = Field(
        default=False,
        description="If true, generates cards but does NOT write to Firestore"
    )


class PredictiveRunResponse(BaseModel):
    cards_created: int
    cards_skipped: int
    articles_processed: int
    region: str
    errors: list[str]
    ran_at: str
    run_id: str


class PredictiveRunSummary(BaseModel):
    run_id: str
    region: str
    cards_created: int
    articles_processed: int
    ran_at: str
    had_errors: bool


# ── POST /predictive/run ──────────────────────────────────────────────────────

@router.post(
    "/run",
    response_model=PredictiveRunResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Trigger predictive NeedCard generation for a region",
    description=(
        "Fetches recent news for the region via Google News RSS, "
        "passes articles to Gemma 4 for synthesis, "
        "and creates NeedCards with source_channel=predictive for any "
        "identified emerging NGO needs. "
        "Takes 20–60 seconds depending on hardware (Gemma 4 processes ~25 articles)."
    ),
)
async def trigger_predictive_run(body: PredictiveRunRequest):
    logger.info(
        f"Predictive run triggered: region={body.region!r} "
        f"min_confidence={body.min_confidence} dry_run={body.dry_run}"
    )

    result = await run_predictive_job(
        region=body.region,
        min_confidence=body.min_confidence,
        max_articles=body.max_articles,
        dry_run=body.dry_run,
    )

    run_id = _store_run(result, body.region, body.dry_run)

    return PredictiveRunResponse(
        cards_created=result.cards_created,
        cards_skipped=result.cards_skipped,
        articles_processed=result.articles_processed,
        region=result.region,
        errors=result.errors,
        ran_at=result.ran_at.isoformat(),
        run_id=run_id,
    )


# ── GET /predictive/runs ──────────────────────────────────────────────────────

@router.get(
    "/runs",
    response_model=list[PredictiveRunSummary],
    summary="List recent predictive job runs",
)
async def list_runs(limit: int = Query(default=20, ge=1, le=100)):
    try:
        from app.db.firestore_client import get_db
        db = get_db()
        docs = (
            db.collection(COL_PREDICTIVE_RUNS)
            .order_by("ran_at", direction="DESCENDING")
            .limit(limit)
            .stream()
        )
        runs = []
        for doc in docs:
            d = doc.to_dict()
            runs.append(PredictiveRunSummary(
                run_id=doc.id,
                region=d.get("region", ""),
                cards_created=d.get("cards_created", 0),
                articles_processed=d.get("articles_processed", 0),
                ran_at=d.get("ran_at", ""),
                had_errors=len(d.get("errors", [])) > 0,
            ))
        return runs
    except Exception as e:
        logger.error(f"Failed to list predictive runs: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ── Helper ────────────────────────────────────────────────────────────────────

def _store_run(result, region: str, dry_run: bool) -> str:
    """Persist run metadata to Firestore. Returns run_id. Non-fatal on failure."""
    try:
        from app.db.firestore_client import get_db
        db = get_db()
        doc_ref = db.collection(COL_PREDICTIVE_RUNS).document()
        doc_ref.set({
            **result.dict(),
            "dry_run": dry_run,
            "stored_at": datetime.now(timezone.utc).isoformat(),
        })
        return doc_ref.id
    except Exception as e:
        logger.warning(f"Could not store predictive run metadata: {e}")
        return "unknown"