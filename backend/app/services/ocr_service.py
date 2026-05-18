"""
ocr_service.py — image → extracted text, Gemma 4 edition.

Renamed from gemini_ocr_service.py. Now routes all vision calls through
llm_client.vision_chat() instead of calling Gemini Vision directly.

With LLM_BACKEND=ollama: uses Gemma 4 E4B multimodal via Ollama natively.
With LLM_BACKEND=gemini: falls back to Gemini 2.0 Flash vision (original stack).

Gemma 4 is natively multimodal — it reads the same prompt and returns the
same JSON schema. No changes to confidence scoring, OCRResult, or the
needs_review flag logic.

One practical difference: Gemma 4 doesn't support responseMimeType JSON mode
(that was a Gemini-specific parameter). The prompt's "return ONLY valid JSON"
instruction handles this instead — same as the extraction service.

Import alias kept for backward compatibility:
  from app.services.ocr_service import extract_text_from_image
Callers that still import from gemini_ocr_service will need to update their
import path — search: `from app.services.gemini_ocr_service` → `ocr_service`.
"""

import json
import logging
import re
from base64 import b64encode
from typing import Optional

logger = logging.getLogger(__name__)

LOW_CONFIDENCE_THRESHOLD = 0.6
OCR_RETRIES = 2

# ── System prompt ─────────────────────────────────────────────────────────────
# Identical to the original — Gemma 4 follows the same constraints.
# responseMimeType JSON mode removed (Gemini-specific); "ONLY valid JSON"
# instruction does the same job for Gemma 4.
OCR_SYSTEM_PROMPT = """You are an OCR specialist for disaster-relief field forms.
Extract ALL readable text from the image and return ONLY valid JSON. No prose, no markdown fences, no explanation before or after.

Return this exact schema:
{
  "extracted_text": "<full verbatim text readable in the image, preserving line breaks as \\n>",
  "language_detected": "<ISO 639-1 code: en | hi | bn | mr | te | ta | or | unknown>",
  "text_regions": [
    {
      "label": "<what this region appears to be: title | field_label | field_value | handwritten_note | printed_text | signature | date>",
      "content": "<text in this region>",
      "legible": <true | false>
    }
  ],
  "illegible_regions_count": <integer, count of regions where text could not be read>,
  "image_quality": "<clear | moderate | poor | unreadable>",
  "confidence_indicators": {
    "is_blurry": <true | false>,
    "is_low_light": <true | false>,
    "is_handwritten": <true | false>,
    "is_printed": <true | false>,
    "partial_occlusion": <true | false>
  }
}

Rules:
- extracted_text must contain every readable word. Do not summarise.
- For illegible words write [illegible] in place of the word.
- If the entire image is unreadable, set extracted_text to "" and image_quality to "unreadable".
- NEVER invent or guess text that is not visible. Only transcribe what you can see.
- Return ONLY the JSON object. No other characters before or after."""

OCR_USER_PROMPT = "Extract all text from this field form image."


# ── Public result type ────────────────────────────────────────────────────────

class OCRResult:
    def __init__(
        self,
        extracted_text: str,
        confidence: float,
        needs_review: bool,
        language: str,
        image_quality: str,
        text_regions: list[dict],
        illegible_count: int,
        confidence_indicators: dict,
        raw_response: str,
    ):
        self.extracted_text = extracted_text
        self.confidence = confidence
        self.needs_review = needs_review
        self.language = language
        self.image_quality = image_quality
        self.text_regions = text_regions
        self.illegible_count = illegible_count
        self.confidence_indicators = confidence_indicators
        self.raw_response = raw_response

    def dict(self):
        return {
            "extracted_text":          self.extracted_text,
            "confidence":              round(self.confidence, 3),
            "needs_review":            self.needs_review,
            "language_detected":       self.language,
            "image_quality":           self.image_quality,
            "text_regions":            self.text_regions,
            "illegible_regions_count": self.illegible_count,
            "confidence_indicators":   self.confidence_indicators,
        }


# ── Main entry point ──────────────────────────────────────────────────────────

async def extract_text_from_image(
    image_bytes: bytes,
    mime_type: str = "image/jpeg",
) -> OCRResult:
    """
    Extract structured text from an image using the configured vision backend.

    Args:
        image_bytes:  raw image bytes (JPEG, PNG, WEBP)
        mime_type:    MIME type string (used by Gemini backend; Ollama ignores it)

    Returns OCRResult. Never raises — returns needs_review=True fallback on failure.
    """
    image_b64 = b64encode(image_bytes).decode()

    last_error = None
    for attempt in range(OCR_RETRIES):
        try:
            from app.services.llm_client import vision_chat
            raw = await vision_chat(
                system=OCR_SYSTEM_PROMPT,
                user=OCR_USER_PROMPT,
                image_b64=image_b64,
                temperature=0.0,    # deterministic for OCR
                max_tokens=2048,
            )
            return _parse_response(raw)

        except Exception as e:
            last_error = e
            logger.warning(f"OCR attempt {attempt + 1}/{OCR_RETRIES} failed: {e}")

    logger.error(f"OCR failed after {OCR_RETRIES} attempts: {last_error}")
    return _manual_review_fallback(str(last_error))


# ── Parsing ───────────────────────────────────────────────────────────────────

def _parse_response(raw: str) -> OCRResult:
    """Parse LLM JSON output and derive a confidence score."""
    # Strip accidental markdown fences (both Gemma 4 and Gemini sometimes add them)
    cleaned = re.sub(r"^```(?:json)?\s*", "", raw.strip())
    cleaned = re.sub(r"\s*```$", "", cleaned)

    parsed = json.loads(cleaned)  # JSONDecodeError → triggers retry

    extracted_text:  str  = parsed.get("extracted_text", "")
    language:        str  = parsed.get("language_detected", "unknown")
    image_quality:   str  = parsed.get("image_quality", "unknown")
    text_regions:    list = parsed.get("text_regions", [])
    illegible_count: int  = parsed.get("illegible_regions_count", 0)
    ci:              dict = parsed.get("confidence_indicators", {})

    confidence = _derive_confidence(
        extracted_text=extracted_text,
        image_quality=image_quality,
        illegible_count=illegible_count,
        text_regions=text_regions,
        confidence_indicators=ci,
    )

    needs_review = (
        confidence < LOW_CONFIDENCE_THRESHOLD
        or image_quality in ("poor", "unreadable")
        or illegible_count > 2
    )

    return OCRResult(
        extracted_text=extracted_text,
        confidence=confidence,
        needs_review=needs_review,
        language=language,
        image_quality=image_quality,
        text_regions=text_regions,
        illegible_count=illegible_count,
        confidence_indicators=ci,
        raw_response=raw,
    )


def _derive_confidence(
    extracted_text: str,
    image_quality: str,
    illegible_count: int,
    text_regions: list,
    confidence_indicators: dict,
) -> float:
    """
    Heuristic confidence score 0.0–1.0.
    Neither Gemma 4 nor Gemini expose token logprobs, so we score from output signals.
    Identical logic to original gemini_ocr_service.
    """
    score = 1.0

    quality_penalty = {"clear": 0.0, "moderate": 0.1, "poor": 0.35, "unreadable": 1.0}
    score -= quality_penalty.get(image_quality, 0.2)

    score -= min(illegible_count * 0.10, 0.40)

    illegible_marker_count = extracted_text.lower().count("[illegible]")
    score -= min(illegible_marker_count * 0.05, 0.25)

    if not extracted_text.strip():
        score -= 0.5

    if confidence_indicators.get("is_blurry"):
        score -= 0.15
    if confidence_indicators.get("is_low_light"):
        score -= 0.10
    if confidence_indicators.get("partial_occlusion"):
        score -= 0.20

    # Slight bonus for successfully parsing handwritten regions
    if confidence_indicators.get("is_handwritten") and len(text_regions) > 0:
        score += 0.05

    return max(0.0, min(1.0, score))


def _manual_review_fallback(error_detail: str) -> OCRResult:
    """Return a safe fallback result when all retries fail."""
    return OCRResult(
        extracted_text="",
        confidence=0.0,
        needs_review=True,
        language="unknown",
        image_quality="unknown",
        text_regions=[],
        illegible_count=0,
        confidence_indicators={},
        raw_response=f"ERROR: {error_detail}",
    )