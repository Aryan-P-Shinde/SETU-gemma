"""
Users + Organisations router.

POST /auth/register/ngo         — NGO self-registration (creates org + NGO_ADMIN user)
POST /auth/register/volunteer   — Volunteer self-registration (creates VOLUNTEER user)
GET  /auth/me                   — Current user profile + role
GET  /auth/me/org               — Current user's organisation

GET  /admin/orgs                — Super admin: list all NGOs (pending/approved)
POST /admin/orgs/{org_id}/approve  — Approve an NGO
POST /admin/orgs/{org_id}/reject   — Reject an NGO

GET  /orgs/{org_id}/volunteers  — List volunteers in org (NGO admin)
"""

import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.models.user import Organisation, OrgStatus, SetuUser, UserRole
from app.services.auth_service import (
    get_current_user,
    require_ngo_admin,
    require_super_admin,
)
from app.db.firestore_client import get_db
from datetime import datetime, timezone

logger = logging.getLogger(__name__)
router = APIRouter(tags=["auth"])


# ── Request models ─────────────────────────────────────────────────────────────

class NGORegisterRequest(BaseModel):
    # Firebase UID is passed so backend can create the user doc
    uid: str
    email: str
    display_name: str = ""
    # Org details
    org_name: str = Field(min_length=2)
    contact_phone: str = ""
    address: str = ""
    city: str = ""
    state: str = ""
    registration_number: str = ""
    focus_areas: list[str] = Field(default_factory=list)


class VolunteerRegisterRequest(BaseModel):
    uid: str
    email: str
    display_name: str = ""


class OrgApprovalRequest(BaseModel):
    notes: str = ""


class MeResponse(BaseModel):
    uid: str
    email: str
    display_name: str
    role: str
    org_id: str | None
    is_active: bool


# ── Helpers ───────────────────────────────────────────────────────────────────

def _write_user(user: SetuUser):
    db = get_db()
    db.collection("users").document(user.uid).set(user.to_firestore())


def _write_org(org: Organisation):
    db = get_db()
    db.collection("orgs").document(org.id).set(org.to_firestore())


def _get_org(org_id: str) -> Organisation | None:
    db = get_db()
    doc = db.collection("orgs").document(org_id).get()
    if not doc.exists:
        return None
    return Organisation.from_firestore(doc.id, doc.to_dict())


# ── Registration ───────────────────────────────────────────────────────────────

@router.post(
    "/auth/register/ngo",
    status_code=status.HTTP_201_CREATED,
    summary="NGO self-registration — creates org (pending) + NGO_ADMIN user doc",
)
async def register_ngo(body: NGORegisterRequest):
    db = get_db()

    # Idempotent — if user doc already exists return it
    existing = db.collection("users").document(body.uid).get()
    if existing.exists:
        user_data = existing.to_dict()
        return {
            "user_uid": body.uid,
            "role": user_data.get("role"),
            "org_id": user_data.get("org_id"),
            "org_status": "existing",
        }

    org_id = str(uuid.uuid4())
    org = Organisation(
        id=org_id,
        name=body.org_name,
        contact_email=body.email,
        contact_phone=body.contact_phone,
        address=body.address,
        city=body.city,
        state=body.state,
        registration_number=body.registration_number,
        focus_areas=body.focus_areas,
        status=OrgStatus.pending,
        admin_uid=body.uid,
    )
    user = SetuUser(
        uid=body.uid,
        email=body.email,
        display_name=body.display_name,
        role=UserRole.ngo_admin,
        org_id=org_id,
        is_active=True,
    )

    _write_org(org)
    _write_user(user)

    logger.info(f"NGO registered: {body.org_name} (org={org_id}, admin={body.uid})")
    return {
        "user_uid": body.uid,
        "role": UserRole.ngo_admin,
        "org_id": org_id,
        "org_status": OrgStatus.pending,
    }


@router.post(
    "/auth/register/volunteer",
    status_code=status.HTTP_201_CREATED,
    summary="Volunteer self-registration — creates VOLUNTEER user doc",
)
async def register_volunteer(body: VolunteerRegisterRequest):
    db = get_db()
    existing = db.collection("users").document(body.uid).get()
    if existing.exists:
        data = existing.to_dict()
        return {"user_uid": body.uid, "role": data.get("role")}

    user = SetuUser(
        uid=body.uid,
        email=body.email,
        display_name=body.display_name,
        role=UserRole.volunteer,
        org_id=None,
        is_active=True,
    )
    _write_user(user)
    logger.info(f"Volunteer user registered: {body.uid}")
    return {"user_uid": body.uid, "role": UserRole.volunteer}


# ── Profile ────────────────────────────────────────────────────────────────────

@router.get("/auth/me", response_model=MeResponse, summary="Current user profile + role")
async def me(user: SetuUser = Depends(get_current_user)):
    return MeResponse(
        uid=user.uid,
        email=user.email,
        display_name=user.display_name,
        role=user.role.value,
        org_id=user.org_id,
        is_active=user.is_active,
    )


@router.get("/auth/me/org", summary="Current user's organisation")
async def me_org(user: SetuUser = Depends(get_current_user)):
    if not user.org_id:
        raise HTTPException(status_code=404, detail="No organisation linked to this account")
    org = _get_org(user.org_id)
    if not org:
        raise HTTPException(status_code=404, detail="Organisation not found")
    return org


# ── Super admin: NGO approvals ─────────────────────────────────────────────────

@router.get(
    "/admin/orgs",
    summary="List all NGO registrations (super admin only)",
)
async def list_orgs(
    status_filter: str | None = None,
    _user: SetuUser = Depends(require_super_admin),
):
    db = get_db()
    q = db.collection("orgs")
    if status_filter:
        q = q.where("status", "==", status_filter)
    docs = q.order_by("created_at", direction="DESCENDING").limit(100).stream()
    return [Organisation.from_firestore(d.id, d.to_dict()) for d in docs]


@router.post(
    "/admin/orgs/{org_id}/approve",
    summary="Approve an NGO registration",
)
async def approve_org(
    org_id: str,
    body: OrgApprovalRequest,
    user: SetuUser = Depends(require_super_admin),
):
    org = _get_org(org_id)
    if not org:
        raise HTTPException(status_code=404, detail="Organisation not found")

    db = get_db()
    db.collection("orgs").document(org_id).update({
        "status": OrgStatus.approved.value,
        "approved_at": datetime.now(timezone.utc).isoformat(),
        "approved_by": user.uid,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    })
    # Activate the admin user
    db.collection("users").document(org.admin_uid).update({"is_active": True})
    logger.info(f"NGO approved: {org_id} by {user.uid}")
    return {"org_id": org_id, "status": "approved"}


@router.post(
    "/admin/orgs/{org_id}/reject",
    summary="Reject an NGO registration",
)
async def reject_org(
    org_id: str,
    body: OrgApprovalRequest,
    user: SetuUser = Depends(require_super_admin),
):
    org = _get_org(org_id)
    if not org:
        raise HTTPException(status_code=404, detail="Organisation not found")

    db = get_db()
    db.collection("orgs").document(org_id).update({
        "status": OrgStatus.rejected.value,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    })
    logger.info(f"NGO rejected: {org_id} by {user.uid}")
    return {"org_id": org_id, "status": "rejected"}