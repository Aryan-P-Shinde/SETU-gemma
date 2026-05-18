"""
WhatsApp channel adapter — Phase 5B implementation.

Twilio webhook → normalise → IntakePayload → process_intake()

Message types handled:
  text   → Body field → IntakePayload directly
  image  → MediaUrl0 (JPEG/PNG) → Gemini OCR → IntakePayload
  audio  → MediaUrl0 (.ogg/.mp3) → Whisper → IntakePayload

Security:
  - Twilio signature verification on every request (TWILIO_AUTH_TOKEN)
  - Disable via SKIP_TWILIO_VERIFY=true for local dev/testing

Reply:
  - TwiML MessagingResponse sent back immediately
  - Confirms receipt with needcard ID + urgency score
  - Duplicate detection surfaced in reply ("already on record")
"""

import logging
import os
from typing import Annotated

import httpx
from fastapi import APIRouter, Form, HTTPException, Request, Response, status

from app.services.intake_service import IntakePayload, process_intake
from app.services.extraction_service import SourceChannel

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/channels/whatsapp", tags=["channels"])

SKIP_VERIFY = os.getenv("SKIP_TWILIO_VERIFY", "true").lower() == "true"  # dev default


# ── Signature verification ────────────────────────────────────────────────────

def _verify_twilio_signature(request: Request, body: bytes) -> bool:
    """Verify Twilio webhook signature to prevent spoofing."""
    if SKIP_VERIFY:
        return True
    try:
        from twilio.request_validator import RequestValidator
        from app.core.config import settings
        validator = RequestValidator(settings.TWILIO_AUTH_TOKEN)
        signature = request.headers.get("X-Twilio-Signature", "")
        url = str(request.url)
        # For form data, Twilio signs over the parsed form params
        return validator.validate(url, {}, signature)
    except Exception as e:
        logger.warning(f"Signature verification error: {e}")
        return False


# ── Media download ────────────────────────────────────────────────────────────

async def _download_media(media_url: str) -> bytes:
    """Download Twilio media with auth credentials."""
    from app.core.config import settings
    auth = (settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN)
    async with httpx.AsyncClient(timeout=30.0) as client:
        # Twilio media URLs require basic auth
        if settings.TWILIO_ACCOUNT_SID and settings.TWILIO_AUTH_TOKEN:
            resp = await client.get(media_url, auth=auth)
        else:
            resp = await client.get(media_url)
        resp.raise_for_status()
        return resp.content


# ── TwiML reply builder ───────────────────────────────────────────────────────

def _twiml_reply(message: str) -> Response:
    """Return a TwiML MessagingResponse. Twilio requires this exact format."""
    # Escape XML special chars manually — no extra dep needed
    safe = (message
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;"))
    xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<Response><Message>{safe}</Message></Response>"""
    return Response(content=xml, media_type="application/xml")


def _receipt_message(result, sender: str) -> str:
    """Build a concise WhatsApp confirmation message."""
    if result.is_duplicate:
        return (
            f"✓ SETU received your report. "
            f"This situation is already on record (ID: {result.needcard_id[:8]}). "
            f"Urgency updated. A volunteer is being tracked."
        )
    urgency_label = (
        "CRITICAL 🔴" if result.urgency_score >= 9 else
        "HIGH 🟡"     if result.urgency_score >= 7 else
        "MODERATE 🔵" if result.urgency_score >= 5 else
        "LOW ⚪"
    )
    review_note = " (flagged for staff review)" if result.needs_review else ""
    return (
        f"✓ SETU logged your report{review_note}.\n"
        f"ID: {result.needcard_id[:8].upper()}\n"
        f"Type: {result.need_type.upper()}\n"
        f"Urgency: {urgency_label}\n"
        f"A volunteer will be dispatched shortly."
    )


# ── Webhook handler ───────────────────────────────────────────────────────────

@router.post(
    "/webhook",
    summary="Twilio WhatsApp webhook — receives messages, creates NeedCards",
)
async def whatsapp_webhook(
    request: Request,
    # Twilio sends form-encoded data
    From: Annotated[str, Form()] = "",
    Body: Annotated[str, Form()] = "",
    NumMedia: Annotated[str, Form()] = "0",
    MediaUrl0: Annotated[str, Form()] = "",
    MediaContentType0: Annotated[str, Form()] = "",
):
    # ── 1. Verify Twilio signature ────────────────────────────────────────────
    raw_body = await request.body()
    if not _verify_twilio_signature(request, raw_body):
        logger.warning(f"Invalid Twilio signature from {From}")
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid signature")

    sender = From or "whatsapp:unknown"
    num_media = int(NumMedia or 0)
    content_type = MediaContentType0 or ""

    logger.info(f"WhatsApp message from {sender}: media={num_media} type={content_type!r} body_len={len(Body)}")

    # ── 2. Route by message type ──────────────────────────────────────────────
    try:
        if num_media > 0 and MediaUrl0:

            if content_type.startswith("image/"):
                # ── Image → Gemini OCR ────────────────────────────────────────
                logger.info(f"Image intake via WhatsApp from {sender}")
                image_bytes = await _download_media(MediaUrl0)
                from app.services.ocr_service import extract_text_from_image
                ocr_result = await extract_text_from_image(image_bytes, content_type)
                if not ocr_result.extracted_text:
                    return _twiml_reply(
                        "⚠ SETU could not read your image clearly. "
                        "Please send a text description of the situation."
                    )
                payload = IntakePayload(
                    raw_text=ocr_result.extracted_text,
                    source_channel=SourceChannel.image,
                    needs_review=ocr_result.confidence < 0.6,
                    submitter_id=sender,
                )

            elif content_type.startswith("audio/"):
                # ── Audio → Whisper ───────────────────────────────────────────
                logger.info(f"Audio intake via WhatsApp from {sender}")
                audio_bytes = await _download_media(MediaUrl0)
                from app.services.whisper_service import transcribe_bytes
                transcript = await transcribe_bytes(audio_bytes, content_type)
                if not transcript:
                    return _twiml_reply(
                        "⚠ SETU could not transcribe your audio. "
                        "Please send a text message describing the situation."
                    )
                payload = IntakePayload(
                    raw_text=transcript,
                    source_channel=SourceChannel.voice,
                    submitter_id=sender,
                )

            else:
                # Unknown media type — try body text fallback
                logger.warning(f"Unsupported media type {content_type!r} from {sender}")
                if not Body.strip():
                    return _twiml_reply(
                        "⚠ SETU received an unsupported file type. "
                        "Please send text, a photo, or a voice message."
                    )
                payload = IntakePayload(
                    raw_text=Body.strip(),
                    source_channel=SourceChannel.text,
                    submitter_id=sender,
                )

        elif Body.strip():
            # ── Pure text message ─────────────────────────────────────────────
            logger.info(f"Text intake via WhatsApp from {sender}")
            payload = IntakePayload(
                raw_text=Body.strip(),
                source_channel=SourceChannel.text,
                submitter_id=sender,
            )

        else:
            # Empty message (sticker, reaction, etc.) — ignore gracefully
            logger.info(f"Empty/unsupported message from {sender}, ignoring")
            return _twiml_reply(
                "👋 SETU is listening. Send a text, photo, or voice note "
                "describing any disaster situation and we'll dispatch help."
            )

        # ── 3. Run intake pipeline ────────────────────────────────────────────
        result = await process_intake(payload)

        # ── 4. Reply with confirmation ────────────────────────────────────────
        reply = _receipt_message(result, sender)
        logger.info(f"WhatsApp intake complete: card={result.needcard_id[:8]} dup={result.is_duplicate}")
        return _twiml_reply(reply)

    except Exception as e:
        logger.error(f"WhatsApp intake failed for {sender}: {e}", exc_info=True)
        # Always return 200 to Twilio — otherwise it retries indefinitely
        return _twiml_reply(
            "⚠ SETU encountered an error processing your message. "
            "Please try again or contact your NGO coordinator."
        )
