"""
Auth service — Firebase ID token verification + role extraction.

Every protected API call passes through get_current_user().
Role-specific guards (require_ngo_admin, require_super_admin) are
FastAPI dependencies that compose on top of it.

Flow:
  1. Client logs in via Firebase Auth (frontend handles this)
  2. Client gets an ID token from Firebase
  3. Client sends: Authorization: Bearer <id_token>
  4. Backend verifies token with Firebase Admin SDK
  5. Backend reads user doc from Firestore users/{uid}
  6. Role is attached to the request context

Bootstrap / demo mode:
  If SKIP_AUTH=true in env (dev only), a synthetic SetuUser with
  NGO_ADMIN role is returned so you can test without a real Firebase project.
"""

import logging
import os
from typing import Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.models.user import SetuUser, UserRole

logger = logging.getLogger(__name__)
bearer_scheme = HTTPBearer(auto_error=False)

SKIP_AUTH = os.getenv("SKIP_AUTH", "true").lower() == "true"  # dev default


# ── User repository helpers (inline — avoids circular import) ─────────────────

async def _get_user_from_firestore(uid: str) -> Optional[SetuUser]:
    try:
        from app.db.firestore_client import get_db
        db = get_db()
        doc = db.collection("users").document(uid).get()
        if not doc.exists:
            return None
        return SetuUser.from_firestore(uid, doc.to_dict())
    except Exception as e:
        logger.warning(f"Firestore user lookup failed for {uid}: {e}")
        return None


# ── Core dependency ────────────────────────────────────────────────────────────

async def get_current_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> SetuUser:
    """
    FastAPI dependency. Verifies Firebase ID token, returns SetuUser.
    Raises 401 if token is missing/invalid.
    Raises 403 if user doc doesn't exist yet (needs onboarding).
    """
    # ── Dev bypass ────────────────────────────────────────────────────────────
    if SKIP_AUTH:
        return SetuUser(
            uid="dev_admin_uid",
            email="dev@setu.org",
            display_name="Dev Admin",
            role=UserRole.ngo_admin,
            org_id="dev_org_001",
            is_active=True,
        )

    # ── Verify Firebase token ─────────────────────────────────────────────────
    if not creds or not creds.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing authentication token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = creds.credentials
    try:
        import firebase_admin.auth as fb_auth
        decoded = fb_auth.verify_id_token(token)
        uid = decoded["uid"]
    except Exception as e:
        logger.warning(f"Token verification failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # ── Load user doc ─────────────────────────────────────────────────────────
    user = await _get_user_from_firestore(uid)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User profile not found. Complete registration first.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account suspended. Contact support.",
        )

    return user


# ── Role guards ───────────────────────────────────────────────────────────────

async def require_ngo_admin(user: SetuUser = Depends(get_current_user)) -> SetuUser:
    if user.role not in (UserRole.ngo_admin, UserRole.super_admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="NGO admin access required",
        )
    return user


async def require_super_admin(user: SetuUser = Depends(get_current_user)) -> SetuUser:
    if user.role != UserRole.super_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Super admin access required",
        )
    return user


async def require_ngo_staff_or_above(user: SetuUser = Depends(get_current_user)) -> SetuUser:
    if user.role not in (UserRole.ngo_staff, UserRole.ngo_admin, UserRole.super_admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="NGO staff access required",
        )
    return user