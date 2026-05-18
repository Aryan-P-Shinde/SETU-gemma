"""
events.py — Event cluster endpoints (Step 5A).

An "event" is a logical grouping of NeedCards that belong to the same
disaster incident — Sikkim floods Sept 2023, Chennai rains Jan 2025, etc.
NeedCards are grouped by their event_id field (added to schema below).

Endpoints:
    POST   /events/{event_id}/debrief   — generate post-crisis intelligence brief
    GET    /events/{event_id}/debrief   — fetch latest stored debrief
    GET    /events/{event_id}/cards     — list all NeedCards in this event cluster
    GET    /events                      — list all known event IDs

The debrief is stored in Firestore under collection: event_debriefs
Document ID: event_id (one debrief per event — regenerating overwrites).
"""

import logging
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel

from app.db.firestore_client import get_db
from app.db import needcard_repo
from app.services.debrief_service import generate_debrief

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/events", tags=["events"])

COL_EVENT_DEBRIEFS = "event_debriefs"


# ── Response models ───────────────────────────────────────────────────────────

class DebriefResponse(BaseModel):
    event_id: str
    brief_text: str
    total_cards: int
    fulfilled_count: int
    fulfillment_rate: float
    generation_failed: bool
    prompt_version: str
    generated_at: str        # ISO8601


class EventSummary(BaseModel):
    event_id: str
    total_cards: int
    open_count: int
    fulfilled_count: int
    earliest_card: Optional[str]   # ISO8601
    latest_card: Optional[str]     # ISO8601
    has_debrief: bool


# ── POST /events/{event_id}/debrief ──────────────────────────────────────────

@router.post(
    "/{event_id}/debrief",
    response_model=DebriefResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Generate post-crisis intelligence brief for an event cluster",
    description=(
        "Queries all NeedCards with matching event_id, passes them to Gemma 4, "
        "and returns a plain-language debrief for the NGO commander. "
        "Overwrites any previously stored debrief for this event."
    ),
)
async def create_debrief(event_id: str):
    cards = await _get_event_cards(event_id)
    if not cards:
        raise HTTPException(
            status_code=404,
            detail=f"No NeedCards found for event_id='{event_id}'. "
                   "Ensure NeedCards have their event_id field set.",
        )

    result = await generate_debrief(event_id=event_id, needcards=cards)

    # Persist to Firestore
    db = get_db()
    db.collection(COL_EVENT_DEBRIEFS).document(event_id).set({
        **result.dict(),
        "stored_at": datetime.now(timezone.utc).isoformat(),
    })

    logger.info(
        f"Debrief stored: event={event_id} cards={result.total_cards} "
        f"failed={result.generation_failed}"
    )
    return DebriefResponse(**result.dict())


# ── GET /events/{event_id}/debrief ───────────────────────────────────────────

@router.get(
    "/{event_id}/debrief",
    response_model=DebriefResponse,
    summary="Fetch the stored debrief for an event",
)
async def get_debrief(event_id: str):
    db = get_db()
    doc = db.collection(COL_EVENT_DEBRIEFS).document(event_id).get()
    if not doc.exists:
        raise HTTPException(
            status_code=404,
            detail=f"No debrief found for event_id='{event_id}'. "
                   "POST /events/{event_id}/debrief to generate one.",
        )
    data = doc.to_dict()
    return DebriefResponse(
        event_id=data["event_id"],
        brief_text=data["brief_text"],
        total_cards=data["total_cards"],
        fulfilled_count=data["fulfilled_count"],
        fulfillment_rate=data.get("fulfillment_rate", 0.0),
        generation_failed=data.get("generation_failed", False),
        prompt_version=data.get("prompt_version", "v1"),
        generated_at=data.get("generated_at", data.get("stored_at", "")),
    )


# ── GET /events/{event_id}/cards ─────────────────────────────────────────────

@router.get(
    "/{event_id}/cards",
    summary="List all NeedCards in an event cluster",
)
async def get_event_cards(event_id: str):
    cards = await _get_event_cards(event_id)
    if not cards:
        raise HTTPException(status_code=404, detail=f"No NeedCards for event_id='{event_id}'")
    return {
        "event_id": event_id,
        "total": len(cards),
        "cards": [c.to_firestore() for c in cards],
    }


# ── GET /events ───────────────────────────────────────────────────────────────

@router.get(
    "",
    summary="List all event IDs with summary stats",
    response_model=list[EventSummary],
)
async def list_events():
    """
    Returns one summary row per distinct event_id found in need_cards.
    Useful for the Command Centre 'Events' view (not yet built in frontend).
    """
    db = get_db()
    # Get all cards that have a non-null event_id
    docs = (
        db.collection("need_cards")
        .where("event_id", "!=", None)
        .stream()
    )

    from app.models.needcard import NeedCard
    cards = [NeedCard.from_firestore(d.id, d.to_dict()) for d in docs]

    # Group by event_id
    events: dict[str, list] = {}
    for card in cards:
        eid = getattr(card, "event_id", None)
        if eid:
            events.setdefault(eid, []).append(card)

    # Check which events already have a debrief
    debrief_ids = set()
    for eid in events:
        doc = db.collection(COL_EVENT_DEBRIEFS).document(eid).get()
        if doc.exists:
            debrief_ids.add(eid)

    summaries = []
    for eid, ecards in events.items():
        created_times = [c.created_at for c in ecards]
        summaries.append(EventSummary(
            event_id=eid,
            total_cards=len(ecards),
            open_count=sum(1 for c in ecards if c.status.value == "open"),
            fulfilled_count=sum(1 for c in ecards if c.status.value == "fulfilled"),
            earliest_card=min(created_times).isoformat() if created_times else None,
            latest_card=max(created_times).isoformat() if created_times else None,
            has_debrief=eid in debrief_ids,
        ))

    return sorted(summaries, key=lambda s: s.earliest_card or "", reverse=True)


# ── Helpers ───────────────────────────────────────────────────────────────────

async def _get_event_cards(event_id: str):
    """Fetch all NeedCards with this event_id from Firestore."""
    db = get_db()
    from app.models.needcard import NeedCard
    docs = (
        db.collection("need_cards")
        .where("event_id", "==", event_id)
        .stream()
    )
    return [NeedCard.from_firestore(d.id, d.to_dict()) for d in docs]