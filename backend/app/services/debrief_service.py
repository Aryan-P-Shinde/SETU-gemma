"""
debrief_service.py — Post-crisis intelligence brief generation (Step 5A).

Called by POST /events/{event_id}/debrief.
Queries all NeedCards in an event cluster, feeds them to Gemma 4,
returns a structured plain-language brief for the NGO commander.

Never raises — returns generation_failed=True on error so the endpoint
can still return a usable response.
"""

import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

logger = logging.getLogger(__name__)

PROMPTS_DIR = Path(__file__).parent.parent / "prompts"
DEBRIEF_RETRIES = 2


class DebriefResult:
    def __init__(
        self,
        event_id: str,
        brief_text: str,
        total_cards: int,
        fulfilled_count: int,
        generation_failed: bool = False,
        prompt_version: str = "v1",
        generated_at: Optional[datetime] = None,
    ):
        self.event_id = event_id
        self.brief_text = brief_text
        self.total_cards = total_cards
        self.fulfilled_count = fulfilled_count
        self.generation_failed = generation_failed
        self.prompt_version = prompt_version
        self.generated_at = generated_at or datetime.now(timezone.utc)

    def dict(self):
        return {
            "event_id": self.event_id,
            "brief_text": self.brief_text,
            "total_cards": self.total_cards,
            "fulfilled_count": self.fulfilled_count,
            "fulfillment_rate": (
                round(self.fulfilled_count / self.total_cards, 2)
                if self.total_cards > 0 else 0.0
            ),
            "generation_failed": self.generation_failed,
            "prompt_version": self.prompt_version,
            "generated_at": self.generated_at.isoformat(),
        }


async def generate_debrief(
    event_id: str,
    needcards: list,          # list[NeedCard] — already fetched by caller
    event_opened: Optional[datetime] = None,
    event_closed: Optional[datetime] = None,
    prompt_version: str = "v1",
) -> DebriefResult:
    """
    Generate a post-crisis intelligence brief for a completed event cluster.

    Args:
        event_id:      The event cluster identifier
        needcards:     All NeedCards belonging to this event
        event_opened:  Earliest created_at in the cluster (derived if None)
        event_closed:  Latest updated_at in the cluster (derived if None)
        prompt_version: Prompt file to use (default "v1")

    Returns DebriefResult. Never raises.
    """
    if not needcards:
        return _fallback(event_id, 0, 0, "No NeedCards found for this event cluster.")

    # Derive event timeline from card timestamps if not explicitly provided
    if event_opened is None:
        event_opened = min(c.created_at for c in needcards)
    if event_closed is None:
        event_closed = max(c.updated_at for c in needcards)

    total_cards = len(needcards)
    fulfilled_count = sum(1 for c in needcards if c.status.value == "fulfilled")

    try:
        prompt_template = _load_prompt(prompt_version)
    except FileNotFoundError as e:
        return _fallback(event_id, total_cards, fulfilled_count, str(e))

    needcards_json = _serialize_needcards(needcards)

    prompt = prompt_template.format(
        event_id=event_id,
        total_cards=total_cards,
        event_opened=event_opened.strftime("%Y-%m-%d %H:%M UTC"),
        event_closed=event_closed.strftime("%Y-%m-%d %H:%M UTC"),
        needcards_json=needcards_json,
    )

    last_error = None
    for attempt in range(DEBRIEF_RETRIES):
        try:
            from app.services.llm_client import chat
            raw = await chat(
                system=prompt,
                user="Write the intelligence brief now.",
                temperature=0.2,    # low variance — we want consistent structure
                max_tokens=1024,
            )
            brief_text = raw.strip()
            logger.info(
                f"Debrief generated: event={event_id} cards={total_cards} "
                f"fulfilled={fulfilled_count} words={len(brief_text.split())}"
            )
            return DebriefResult(
                event_id=event_id,
                brief_text=brief_text,
                total_cards=total_cards,
                fulfilled_count=fulfilled_count,
                generation_failed=False,
                prompt_version=prompt_version,
            )
        except Exception as e:
            last_error = e
            logger.warning(f"Debrief generation attempt {attempt + 1}/{DEBRIEF_RETRIES} failed: {e}")

    logger.error(f"Debrief generation failed after {DEBRIEF_RETRIES} attempts: {last_error}")
    return _fallback(event_id, total_cards, fulfilled_count, str(last_error))


# ── Helpers ───────────────────────────────────────────────────────────────────

def _serialize_needcards(needcards: list) -> str:
    """
    Compact serialization for the prompt — keep only fields useful for analysis.
    Strips embeddings, source hashes, and internal metadata.
    """
    KEEP_FIELDS = {
        "id", "need_type", "description_clean", "urgency_score_base",
        "urgency_score_eff", "urgency_reasoning", "affected_count",
        "skills_needed", "location_text_raw", "geo_lat", "geo_lng",
        "geo_confidence", "report_count", "status",
        "created_at", "updated_at", "source_channel",
    }
    result = []
    for card in needcards:
        d = card.model_dump()
        compact = {k: v for k, v in d.items() if k in KEEP_FIELDS}
        # Convert datetimes to readable strings
        for ts in ("created_at", "updated_at"):
            if isinstance(compact.get(ts), datetime):
                compact[ts] = compact[ts].strftime("%Y-%m-%d %H:%M UTC")
            elif isinstance(compact.get(ts), str):
                pass  # already string
        result.append(compact)
    return json.dumps(result, ensure_ascii=False, indent=2)


def _load_prompt(version: str) -> str:
    path = PROMPTS_DIR / f"debrief_{version}.txt"
    if not path.exists():
        raise FileNotFoundError(f"Debrief prompt not found: {path}")
    return path.read_text(encoding="utf-8")


def _fallback(event_id: str, total_cards: int, fulfilled_count: int, reason: str) -> DebriefResult:
    logger.error(f"Debrief fallback triggered for event={event_id}: {reason}")
    text = (
        f"[Debrief generation failed for event {event_id}. "
        f"Manual analysis required. Error: {reason[:120]}]"
    )
    return DebriefResult(
        event_id=event_id,
        brief_text=text,
        total_cards=total_cards,
        fulfilled_count=fulfilled_count,
        generation_failed=True,
        prompt_version="fallback",
    )