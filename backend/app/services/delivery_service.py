"""
delivery_service.py — sends approved briefs to volunteers.

Channels:
  V1:   FCM push notification (in-app, Firebase Cloud Messaging)
  V1.1: WhatsApp via Twilio  ← NOW IMPLEMENTED (Step 5B)
  V1.1: SMS via Twilio       ← fallback for non-smartphone volunteers

Routing logic:
  1. Volunteer has fcm_token              → FCM push
  2. No FCM token, has phone              → WhatsApp (preferred_channel=whatsapp or default)
  3. No FCM token, preferred_channel=sms → Twilio SMS (truncated brief)
  4. Nothing available                    → log warning, return failure

Design: DeliveryService is a thin dispatcher. Each channel is a strategy.
Adding a new channel = add a _send_X() function and one elif branch in deliver_brief().
"""

import logging
import os
from dataclasses import dataclass
from enum import Enum
from typing import Optional

import httpx

logger = logging.getLogger(__name__)


class DeliveryChannel(str, Enum):
    fcm       = "fcm"
    whatsapp  = "whatsapp"
    sms       = "sms"


@dataclass
class DeliveryResult:
    success: bool
    channel: DeliveryChannel
    message_id: Optional[str] = None
    error: Optional[str] = None


async def deliver_brief(
    brief_text: str,
    map_link: Optional[str],
    volunteer_id: str,
    dispatch_id: str,
    fcm_token: Optional[str] = None,
    volunteer_phone: Optional[str] = None,
    preferred_channel: str = "whatsapp",
) -> DeliveryResult:
    """
    Send an approved brief to a volunteer.

    Priority:
      FCM  (if fcm_token available)
      →  WhatsApp / SMS  (if volunteer_phone available)
      →  log + fail gracefully (never raises)
    """
    # ── Channel 1: FCM push ───────────────────────────────────────────────────
    if fcm_token:
        return await _send_fcm(brief_text, map_link, fcm_token, dispatch_id)

    # ── Channel 2: WhatsApp / SMS via Twilio ──────────────────────────────────
    if volunteer_phone:
        if preferred_channel == "sms":
            return await _send_sms(brief_text, volunteer_phone)
        else:
            return await _send_whatsapp(brief_text, map_link, volunteer_phone)

    # ── No channel available ──────────────────────────────────────────────────
    logger.warning(
        f"No delivery channel for volunteer {volunteer_id} — "
        f"brief not pushed. Volunteer will see it on next app open."
    )
    return DeliveryResult(
        success=False,
        channel=DeliveryChannel.fcm,
        error="No FCM token or phone number registered for this volunteer",
    )


# ── WhatsApp (Twilio) ─────────────────────────────────────────────────────────

async def _send_whatsapp(
    brief_text: str,
    map_link: Optional[str],
    phone: str,
) -> DeliveryResult:
    """
    Send brief via Twilio WhatsApp API.

    phone format: E.164 without whatsapp: prefix, e.g. '+919876543210'
    Twilio wraps it to 'whatsapp:+919876543210' internally.

    Requires env vars:
      TWILIO_ACCOUNT_SID
      TWILIO_AUTH_TOKEN
      TWILIO_WHATSAPP_FROM   e.g. 'whatsapp:+14155238886'
    """
    from app.core.config import settings

    sid   = settings.TWILIO_ACCOUNT_SID
    token = settings.TWILIO_AUTH_TOKEN
    from_ = settings.TWILIO_WHATSAPP_FROM

    if not all([sid, token, from_]):
        logger.warning("Twilio credentials not configured — WhatsApp delivery skipped")
        return DeliveryResult(
            success=False,
            channel=DeliveryChannel.whatsapp,
            error="TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_WHATSAPP_FROM not set",
        )

    # Normalise destination number
    to = phone if phone.startswith("whatsapp:") else f"whatsapp:{phone}"

    # Build message body — WhatsApp supports up to 4096 chars
    body = brief_text
    if map_link:
        body = f"{brief_text}\n\n📍 Map: {map_link}"
    if len(body) > 4000:
        body = body[:3997] + "…"

    url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                url,
                data={"From": from_, "To": to, "Body": body},
                auth=(sid, token),
            )
            resp.raise_for_status()
            data = resp.json()

        message_sid = data.get("sid", "")
        logger.info(f"WhatsApp sent: dispatch={phone} msg_sid={message_sid}")
        return DeliveryResult(
            success=True,
            channel=DeliveryChannel.whatsapp,
            message_id=message_sid,
        )

    except httpx.HTTPStatusError as e:
        error = f"Twilio HTTP {e.response.status_code}: {e.response.text[:200]}"
        logger.error(f"WhatsApp send failed: {error}")
        return DeliveryResult(success=False, channel=DeliveryChannel.whatsapp, error=error)

    except Exception as e:
        logger.error(f"WhatsApp send unexpected error: {e}")
        return DeliveryResult(success=False, channel=DeliveryChannel.whatsapp, error=str(e))


# ── SMS fallback ──────────────────────────────────────────────────────────────

async def _send_sms(
    brief_text: str,
    phone: str,
) -> DeliveryResult:
    """
    SMS fallback for non-smartphone volunteers via Twilio SMS.
    Truncates to 320 chars (2 SMS segments) — no map link, plain text only.
    """
    from app.core.config import settings

    sid   = settings.TWILIO_ACCOUNT_SID
    token = settings.TWILIO_AUTH_TOKEN
    from_ = settings.TWILIO_WHATSAPP_FROM.replace("whatsapp:", "") if settings.TWILIO_WHATSAPP_FROM else ""

    if not all([sid, token, from_]):
        return DeliveryResult(
            success=False,
            channel=DeliveryChannel.sms,
            error="Twilio credentials not configured",
        )

    # Strip emojis and truncate for SMS
    body = brief_text[:317] + "…" if len(brief_text) > 320 else brief_text
    to = phone.replace("whatsapp:", "")

    url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                url,
                data={"From": from_, "To": to, "Body": body},
                auth=(sid, token),
            )
            resp.raise_for_status()
            data = resp.json()

        message_sid = data.get("sid", "")
        logger.info(f"SMS sent: to={to} msg_sid={message_sid}")
        return DeliveryResult(success=True, channel=DeliveryChannel.sms, message_id=message_sid)

    except httpx.HTTPStatusError as e:
        error = f"Twilio HTTP {e.response.status_code}: {e.response.text[:200]}"
        logger.error(f"SMS send failed: {error}")
        return DeliveryResult(success=False, channel=DeliveryChannel.sms, error=error)

    except Exception as e:
        logger.error(f"SMS unexpected error: {e}")
        return DeliveryResult(success=False, channel=DeliveryChannel.sms, error=str(e))


# ── FCM (unchanged from V1) ───────────────────────────────────────────────────

async def _send_fcm(
    brief_text: str,
    map_link: Optional[str],
    fcm_token: str,
    dispatch_id: str,
) -> DeliveryResult:
    from app.core.config import settings
    project_id = settings.FIREBASE_PROJECT_ID
    if not project_id:
        return DeliveryResult(
            success=False,
            channel=DeliveryChannel.fcm,
            error="FIREBASE_PROJECT_ID not set",
        )

    preview = brief_text[:200] + "…" if len(brief_text) > 200 else brief_text

    payload = {
        "message": {
            "token": fcm_token,
            "notification": {
                "title": "🚨 New Mission Brief",
                "body": preview,
            },
            "data": {
                "dispatch_id": dispatch_id,
                "type": "brief",
                "map_link": map_link or "",
            },
            "android": {
                "priority": "HIGH",
                "notification": {
                    "channel_id": "missions",
                    "sound": "default",
                },
            },
            "apns": {
                "payload": {
                    "aps": {
                        "alert": {"title": "New Mission", "body": preview},
                        "sound": "default",
                        "badge": 1,
                    }
                }
            },
        }
    }

    try:
        access_token = await _get_fcm_access_token()
        url = f"https://fcm.googleapis.com/v1/projects/{project_id}/messages:send"

        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                url,
                json=payload,
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "Content-Type": "application/json",
                },
            )
            resp.raise_for_status()
            data = resp.json()

        message_id = data.get("name", "")
        logger.info(f"FCM sent: dispatch={dispatch_id} message_id={message_id}")
        return DeliveryResult(success=True, channel=DeliveryChannel.fcm, message_id=message_id)

    except httpx.HTTPStatusError as e:
        error = f"FCM HTTP {e.response.status_code}: {e.response.text[:200]}"
        logger.error(f"FCM send failed: {error}")
        return DeliveryResult(success=False, channel=DeliveryChannel.fcm, error=error)

    except Exception as e:
        logger.error(f"FCM send unexpected error: {e}")
        return DeliveryResult(success=False, channel=DeliveryChannel.fcm, error=str(e))


async def _get_fcm_access_token() -> str:
    try:
        import google.auth
        import google.auth.transport.requests
        credentials, _ = google.auth.default(
            scopes=["https://www.googleapis.com/auth/firebase.messaging"]
        )
        credentials.refresh(google.auth.transport.requests.Request())
        return credentials.token
    except Exception as e:
        raise RuntimeError(f"Could not obtain FCM access token: {e}") from e