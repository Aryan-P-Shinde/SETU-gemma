"""
predictive_service.py — News-driven predictive NeedCard generation (Step 5B).

Pipeline:
    fetch_news(region) → [articles]
    → Gemma 4 synthesises → [PredictiveCard]
    → NeedCard.from_predictive() written to Firestore with source_channel=predictive

Predictive cards are structurally identical to human-filed NeedCards with three
additional fields that are ONLY present on predictive cards:
    prediction_confidence  float 0-1   — how confident Gemma 4 is
    prediction_signals     list[str]   — article headlines that triggered this
    pre_position_actions   list[str]   — concrete NGO actions to take now

This service is called by:
    POST /predictive/run          — manual trigger from Command Centre
    Scheduled job (Cloud Scheduler → Cloud Run → this endpoint)
"""

import json
import logging
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from app.models.needcard import NeedCard, NeedType, SourceChannel, NeedStatus
from app.services.news_fetcher import fetch_news

logger = logging.getLogger(__name__)

PROMPTS_DIR = Path(__file__).parent.parent / "prompts"
PREDICTIVE_RETRIES = 2


# ── Result model ──────────────────────────────────────────────────────────────

class PredictiveResult:
    def __init__(
        self,
        cards_created: int,
        cards_skipped: int,
        articles_processed: int,
        region: str,
        errors: list[str],
        ran_at: Optional[datetime] = None,
    ):
        self.cards_created      = cards_created
        self.cards_skipped      = cards_skipped
        self.articles_processed = articles_processed
        self.region             = region
        self.errors             = errors
        self.ran_at             = ran_at or datetime.now(timezone.utc)

    def dict(self):
        return {
            "cards_created":       self.cards_created,
            "cards_skipped":       self.cards_skipped,
            "articles_processed":  self.articles_processed,
            "region":              self.region,
            "errors":              self.errors,
            "ran_at":              self.ran_at.isoformat(),
        }


# ── Main entry point ──────────────────────────────────────────────────────────

async def run_predictive_job(
    region: str,
    min_confidence: float = 0.35,
    max_articles: int = 25,
    dry_run: bool = False,
) -> PredictiveResult:
    """
    Fetch news for a region, ask Gemma 4 to identify upcoming NGO needs,
    and write new predictive NeedCards to Firestore.

    Args:
        region:          Geographic region to monitor, e.g. "Mumbai", "Assam"
        min_confidence:  Discard cards below this prediction_confidence (default 0.35)
        max_articles:    Max articles to feed to Gemma 4 per run
        dry_run:         If True, generates cards but does NOT write to Firestore

    Returns PredictiveResult. Never raises.
    """
    errors: list[str] = []
    ran_at = datetime.now(timezone.utc)

    # ── 1. Fetch news ─────────────────────────────────────────────────────────
    try:
        articles = await fetch_news(region=region, max_articles=max_articles)
    except Exception as e:
        msg = f"News fetch failed: {e}"
        logger.error(msg)
        return PredictiveResult(0, 0, 0, region, [msg], ran_at)

    if not articles:
        logger.info(f"Predictive job: no articles for region={region!r}, skipping")
        return PredictiveResult(0, 0, 0, region, ["No news articles found"], ran_at)

    # ── 2. Ask Gemma 4 to synthesise ──────────────────────────────────────────
    try:
        raw_cards = await _synthesise(region, articles)
    except Exception as e:
        msg = f"Gemma 4 synthesis failed: {e}"
        logger.error(msg)
        return PredictiveResult(0, 0, len(articles), region, [msg], ran_at)

    if not raw_cards:
        logger.info(f"Predictive job: Gemma 4 found no actionable situations for {region!r}")
        return PredictiveResult(0, 0, len(articles), region, [], ran_at)

    # ── 3. Filter by confidence, build NeedCards, write to Firestore ─────────
    cards_created = 0
    cards_skipped = 0

    for raw in raw_cards:
        confidence = raw.get("prediction_confidence", 0.0)
        if confidence < min_confidence:
            logger.info(
                f"Predictive card skipped (confidence={confidence:.2f} < {min_confidence}): "
                f"{raw.get('description_clean', '')[:60]}"
            )
            cards_skipped += 1
            continue

        try:
            card = _build_needcard(raw, region)
        except Exception as e:
            msg = f"NeedCard build failed: {e} | raw={str(raw)[:200]}"
            logger.warning(msg)
            errors.append(msg)
            cards_skipped += 1
            continue

        if not dry_run:
            try:
                from app.db import needcard_repo
                await needcard_repo.create(card)
                logger.info(
                    f"Predictive NeedCard created: id={card.id[:8]} "
                    f"type={card.need_type.value} "
                    f"confidence={confidence:.2f} "
                    f"region={region!r}"
                )
            except Exception as e:
                msg = f"Firestore write failed for predictive card: {e}"
                logger.error(msg)
                errors.append(msg)
                cards_skipped += 1
                continue

        cards_created += 1

    return PredictiveResult(
        cards_created=cards_created,
        cards_skipped=cards_skipped,
        articles_processed=len(articles),
        region=region,
        errors=errors,
        ran_at=ran_at,
    )


# ── Gemma 4 synthesis ─────────────────────────────────────────────────────────

async def _synthesise(region: str, articles: list[dict]) -> list[dict]:
    """
    Pass news articles to Gemma 4 and parse the predictive card list.
    Returns list of raw card dicts from the model. Raises on total failure.
    """
    prompt_template = _load_prompt()
    articles_json = json.dumps(articles, ensure_ascii=False, indent=2)
    fetched_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    system_prompt = prompt_template.format(
        region=region,
        fetched_at=fetched_at,
        article_count=len(articles),
        articles_json=articles_json,
    )

    last_error = None
    for attempt in range(PREDICTIVE_RETRIES):
        try:
            from app.services.llm_client import chat
            raw = await chat(
                system=system_prompt,
                user="Analyse these articles and generate predictive NeedCards now.",
                temperature=0.2,
                max_tokens=2048,
            )
            return _parse_response(raw)
        except Exception as e:
            last_error = e
            logger.warning(f"Predictive synthesis attempt {attempt + 1}/{PREDICTIVE_RETRIES}: {e}")

    raise RuntimeError(f"All synthesis attempts failed: {last_error}")


def _parse_response(raw: str) -> list[dict]:
    """
    Parse Gemma 4 JSON response robustly.
    Handles markdown fences, prose preamble, and partial output.
    """
    text = raw.strip()

    # Strategy 1: find outermost { } block and parse that directly
    start = text.find('{')
    end   = text.rfind('}')
    if start != -1 and end != -1 and end > start:
        try:
            data = json.loads(text[start:end + 1])
            cards = data.get("predictive_cards", [])
            if isinstance(cards, list):
                return cards
        except json.JSONDecodeError:
            pass

    # Strategy 2: strip all markdown fences then try again
    cleaned = re.sub(r"```(?:json)?", "", text).strip()
    start = cleaned.find('{')
    end   = cleaned.rfind('}')
    if start != -1 and end != -1 and end > start:
        try:
            data = json.loads(cleaned[start:end + 1])
            cards = data.get("predictive_cards", [])
            if isinstance(cards, list):
                return cards
        except json.JSONDecodeError:
            pass

    # Strategy 3: model returned explicit empty list
    if '"predictive_cards": []' in text or '"predictive_cards":[]' in text:
        return []

    raise ValueError(
        f"Could not extract predictive_cards from Gemma response. "
        f"First 200 chars: {text[:200]}"
    )


# ── NeedCard builder ──────────────────────────────────────────────────────────

def _build_needcard(raw: dict, region: str) -> NeedCard:
    """
    Build a NeedCard from a raw predictive card dict.
    Adds predictive-only fields as extra Firestore fields (stored but not in base model).
    """
    urgency = float(raw.get("urgency_score", 4.0))
    urgency = max(0.0, min(10.0, urgency))

    # Geo: predictive cards don't have precise coordinates yet — geocode later
    # For now, store location_text_raw and set geo_confidence=0 to flag for review
    card = NeedCard(
        need_type=NeedType(raw.get("need_type", "other")),
        description_clean=raw.get("description_clean", "")[:500],
        urgency_score_base=urgency,
        urgency_score_eff=urgency,
        urgency_reasoning=raw.get("urgency_reasoning", ""),
        affected_count=raw.get("affected_count"),
        skills_needed=_validate_skills(raw.get("skills_needed", [])),
        location_text_raw=raw.get("location_text", region),
        geo_lat=0.0,
        geo_lng=0.0,
        geo_confidence=0.0,
        source_channel=SourceChannel.predictive,
        needs_review=True,    # always flagged — commander reviews before acting
        status=NeedStatus.open,
    )

    # Attach predictive-only fields — stored on Firestore doc, not in base NeedCard model
    # These are read back by the frontend to render the distinct predictive card view
    card._predictive_meta = {
        "prediction_confidence":  float(raw.get("prediction_confidence", 0.5)),
        "prediction_signals":     raw.get("prediction_signals", [])[:5],
        "pre_position_actions":   raw.get("pre_position_actions", [])[:3],
        "region":                 region,
    }

    return card


def _validate_skills(skills: list) -> list[str]:
    """Keep only canonical skills, silently drop others."""
    from app.services.extraction_service import CANONICAL_SKILLS
    return [s for s in skills if isinstance(s, str) and s in CANONICAL_SKILLS]


def _load_prompt() -> str:
    path = PROMPTS_DIR / "predictive_v1.txt"
    if not path.exists():
        raise FileNotFoundError(f"Predictive prompt not found: {path}")
    return path.read_text(encoding="utf-8")