"""
LLM extraction service — text → structured NeedCard fields.

All three intake channels funnel here:
  voice  → transcript string  ──┐
  image  → extracted_text     ──┼──► extract_need_fields() ──► ExtractionResult
  text   → raw text           ──┘

Gemma 4 edition changes vs original:
  - All LLM calls go through llm_client.chat() instead of direct Gemini HTTP calls.
  - LLM_BACKEND=ollama (default) routes to Gemma 4 E4B via Ollama locally.
  - LLM_BACKEND=gemini routes to Gemini Flash (original stack, preserved).
  - Multilingual input (Hindi / Marathi / Bengali / Tamil) is handled natively by
    Gemma 4 — the extraction prompt instructs it to output English NeedCard fields
    regardless of input language.
  - Groq fallback removed — not needed when running locally offline.
  - Everything else (Pydantic models, retry logic, failed-extraction fallback,
    canonical skill validation) is unchanged from the Solution Challenge version.
"""

import json
import logging
import re
from enum import Enum
from pathlib import Path
from typing import Optional

from pydantic import BaseModel, Field, field_validator

logger = logging.getLogger(__name__)

EXTRACTION_RETRIES = 2   # total attempts before giving up
PROMPTS_DIR = Path(__file__).parent.parent / "prompts"


# ── Enums ─────────────────────────────────────────────────────────────────────

class NeedType(str, Enum):
    medical   = "medical"
    food      = "food"
    shelter   = "shelter"
    water     = "water"
    rescue    = "rescue"
    logistics = "logistics"
    other     = "other"


class SourceChannel(str, Enum):
    voice      = "voice"
    image      = "image"
    text       = "text"
    whatsapp   = "whatsapp"
    predictive = "predictive"   # Gemma 4 edition — pre-crisis signal cards


CANONICAL_SKILLS = {
    "medical_first_aid", "medical_doctor", "medical_nurse", "medical_paramedic",
    "food_distribution", "food_cooking", "water_purification", "water_distribution",
    "search_rescue", "structural_assessment", "debris_clearance",
    "mental_health_counseling", "child_care", "elderly_care",
    "logistics_driver", "logistics_boat_operator", "logistics_coordination",
    "translation_hindi", "translation_bengali", "translation_telugu",
    "translation_tamil", "translation_marathi",
    "engineering_civil", "engineering_electrical", "legal_aid", "communications",
}


# ── Pydantic response model ───────────────────────────────────────────────────

class ExtractionResult(BaseModel):
    need_type:          NeedType
    description_clean:  str = Field(min_length=5)
    urgency_reasoning:  str = Field(min_length=10)
    urgency_score:      float = Field(ge=0.0, le=10.0)
    affected_count:     Optional[int] = Field(default=None, ge=1)
    skills_needed:      list[str] = Field(default_factory=list)
    location_text:      str = ""
    contact_name:       Optional[str] = None
    contact_detail:     Optional[str] = None

    # ── Service metadata (not from LLM) ──────────────────────────────────────
    source_channel:     SourceChannel = SourceChannel.text
    raw_input:          str = ""
    extraction_failed:  bool = False
    prompt_version:     str = "v1"

    @field_validator("urgency_score", mode="before")
    @classmethod
    def round_urgency(cls, v):
        return round(float(v), 1)

    @field_validator("skills_needed", mode="before")
    @classmethod
    def validate_skills(cls, v):
        if not isinstance(v, list):
            return []
        valid = []
        for skill in v:
            if skill in CANONICAL_SKILLS:
                valid.append(skill)
            else:
                logger.warning(f"Non-canonical skill dropped: {skill!r}")
        return valid

    @field_validator("affected_count", mode="before")
    @classmethod
    def coerce_affected_count(cls, v):
        if v is None:
            return None
        try:
            n = int(v)
            return n if n > 0 else None
        except (TypeError, ValueError):
            return None

    @field_validator("contact_detail", "contact_name", mode="before")
    @classmethod
    def empty_string_to_none(cls, v):
        if v == "" or v == "null":
            return None
        return v

    def dict_for_needcard(self) -> dict:
        """Return fields ready to merge into a NeedCard document."""
        return {
            "need_type":           self.need_type.value,
            "description_clean":  self.description_clean,
            "urgency_reasoning":  self.urgency_reasoning,
            "urgency_score_base": self.urgency_score,
            "affected_count":     self.affected_count,
            "skills_needed":      self.skills_needed,
            "location_text_raw":  self.location_text,
            "contact_name":       self.contact_name,
            "contact_detail":     self.contact_detail,
            "source_channel":     self.source_channel.value,
            "extraction_failed":  self.extraction_failed,
            "prompt_version":     self.prompt_version,
        }


# ── Prompt loading ────────────────────────────────────────────────────────────

def _load_prompt(version: str = "v1") -> str:
    path = PROMPTS_DIR / f"extraction_{version}.txt"
    if not path.exists():
        raise FileNotFoundError(f"Extraction prompt not found: {path}")
    return path.read_text(encoding="utf-8")


# ── Main entry point ──────────────────────────────────────────────────────────

async def extract_need_fields(
    raw_text: str,
    source_channel: SourceChannel = SourceChannel.text,
    prompt_version: str = "v1",
) -> ExtractionResult:
    """
    Extract structured NeedCard fields from raw text (any channel).

    Retries up to EXTRACTION_RETRIES times on parse/validation failure.
    Returns extraction_failed=True fallback if all attempts fail — never raises.

    Input language: Hindi / Marathi / Bengali / Tamil / English all accepted.
    Output: always English NeedCard fields (Gemma 4 translates internally).
    """
    if not raw_text or not raw_text.strip():
        return _failed_extraction("Empty input text", raw_text, source_channel, prompt_version)

    try:
        system_prompt = _load_prompt(prompt_version)
    except FileNotFoundError as e:
        raise RuntimeError(str(e))

    user_message = f"Field report:\n\n{raw_text}"

    last_error = None
    for attempt in range(EXTRACTION_RETRIES):
        try:
            from app.services.llm_client import chat
            raw_json = await chat(
                system=system_prompt,
                user=user_message,
                temperature=0.1,
                max_tokens=1024,
            )
            return _parse_and_validate(raw_json, source_channel, raw_text, prompt_version)

        except Exception as e:
            last_error = e
            logger.warning(f"Extraction attempt {attempt + 1}/{EXTRACTION_RETRIES} failed: {e}")

    logger.error(f"Extraction failed after {EXTRACTION_RETRIES} attempts: {last_error}")
    return _failed_extraction(str(last_error), raw_text, source_channel, prompt_version)


# ── Parsing ───────────────────────────────────────────────────────────────────

def _parse_and_validate(
    raw_json: str,
    source_channel: SourceChannel,
    raw_input: str,
    prompt_version: str,
) -> ExtractionResult:
    # Strip accidental markdown fences (Gemma 4 sometimes adds them)
    cleaned = re.sub(r"^```(?:json)?\s*", "", raw_json.strip())
    cleaned = re.sub(r"\s*```$", "", cleaned)

    parsed = json.loads(cleaned)  # JSONDecodeError → retry

    # Inject service-level metadata
    parsed["source_channel"]    = source_channel.value
    parsed["raw_input"]         = raw_input
    parsed["extraction_failed"] = False
    parsed["prompt_version"]    = prompt_version

    return ExtractionResult(**parsed)  # ValidationError → retry


def _failed_extraction(
    reason: str,
    raw_input: str,
    source_channel: SourceChannel,
    prompt_version: str,
) -> ExtractionResult:
    """
    Safe fallback when all extraction attempts fail.
    Stores raw input so the NGO can review manually.
    Sets urgency_score=5.0 (medium) so the card doesn't get buried.
    """
    return ExtractionResult(
        need_type=NeedType.other,
        description_clean="[Extraction failed — raw input preserved for manual review]",
        urgency_reasoning=f"Automatic extraction failed: {reason}. Defaulting to medium urgency.",
        urgency_score=5.0,
        affected_count=None,
        skills_needed=[],
        location_text="",
        contact_name=None,
        contact_detail=None,
        source_channel=source_channel,
        raw_input=raw_input,
        extraction_failed=True,
        prompt_version=prompt_version,
    )