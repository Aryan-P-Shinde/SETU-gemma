"""
Volunteers router.

GET  /volunteers                        → List all volunteers (with seed fallback)
POST /volunteers                        → Register a new volunteer
GET  /volunteers/{volunteer_id}         → Volunteer profile
PATCH /volunteers/{volunteer_id}        → Update volunteer (availability, skills, location)
GET  /volunteers/{volunteer_id}/history → Last 20 dispatch records for this volunteer
"""

import logging
import uuid
from typing import Optional

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.db import volunteer_repo, dispatch_repo
from app.models.volunteer import Volunteer, AvailabilityStatus
from app.models.dispatch import DispatchRecord

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/volunteers", tags=["volunteers"])


# ── Request/response models ────────────────────────────────────────────────────

class VolunteerCreate(BaseModel):
    name: str = Field(min_length=1)
    phone: str = ""
    language_pref: str = "en"
    skills: list[str] = Field(default_factory=list)
    current_lat: float = Field(ge=-90.0, le=90.0)
    current_lng: float = Field(ge=-180.0, le=180.0)
    max_radius_km: int = Field(default=10, ge=1, le=200)


class VolunteerUpdate(BaseModel):
    availability: Optional[str] = None
    skills: Optional[list[str]] = None
    current_lat: Optional[float] = None
    current_lng: Optional[float] = None
    max_radius_km: Optional[int] = None
    language_pref: Optional[str] = None


class VolunteerListResponse(BaseModel):
    volunteers: list[Volunteer]
    total: int
    is_seed: bool


# ── Endpoints ──────────────────────────────────────────────────────────────────

@router.get(
    "",
    response_model=VolunteerListResponse,
    summary="List all volunteers — returns seed data when Firestore is empty",
)
async def list_volunteers(limit: int = 100):
    volunteers = await volunteer_repo.list_all(limit=limit)
    is_seed = len(volunteers) > 0 and volunteers[0].id.startswith("seed_vol_")
    return VolunteerListResponse(
        volunteers=volunteers,
        total=len(volunteers),
        is_seed=is_seed,
    )


@router.post(
    "",
    response_model=Volunteer,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new volunteer",
)
async def create_volunteer(body: VolunteerCreate):
    geohash_4, geohash_5 = _simple_geohash(body.current_lat, body.current_lng)
    volunteer = Volunteer(
        id=str(uuid.uuid4()),
        name=body.name,
        phone=body.phone,
        language_pref=body.language_pref,
        skills=body.skills,
        current_lat=body.current_lat,
        current_lng=body.current_lng,
        max_radius_km=body.max_radius_km,
        availability=AvailabilityStatus.available,
        geohash_4=geohash_4,
        geohash_5=geohash_5,
    )
    await volunteer_repo.create(volunteer)
    logger.info(f"Volunteer registered: {volunteer.id} ({volunteer.name})")
    return volunteer


@router.get(
    "/{volunteer_id}",
    response_model=Volunteer,
    summary="Get a volunteer profile",
)
async def get_volunteer(volunteer_id: str):
    volunteer = await volunteer_repo.get(volunteer_id)
    if volunteer is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Volunteer {volunteer_id} not found",
        )
    return volunteer


@router.patch(
    "/{volunteer_id}",
    response_model=Volunteer,
    summary="Update volunteer availability, skills, or location",
)
async def update_volunteer(volunteer_id: str, body: VolunteerUpdate):
    volunteer = await volunteer_repo.get(volunteer_id)
    if volunteer is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Volunteer {volunteer_id} not found",
        )
    fields: dict = {}
    if body.availability is not None:
        try:
            fields["availability"] = AvailabilityStatus(body.availability).value
        except ValueError:
            raise HTTPException(status_code=400, detail=f"Invalid availability: {body.availability}")
    if body.skills is not None:
        fields["skills"] = body.skills
    if body.current_lat is not None:
        fields["current_lat"] = body.current_lat
    if body.current_lng is not None:
        fields["current_lng"] = body.current_lng
    if body.max_radius_km is not None:
        fields["max_radius_km"] = body.max_radius_km
    if body.language_pref is not None:
        fields["language_pref"] = body.language_pref
    if fields:
        await volunteer_repo.update_fields(volunteer_id, fields)
    updated = await volunteer_repo.get(volunteer_id)
    return updated


@router.get(
    "/{volunteer_id}/history",
    response_model=list[DispatchRecord],
    summary="Get dispatch history for a volunteer (last 20)",
)
async def get_volunteer_history(volunteer_id: str):
    volunteer = await volunteer_repo.get(volunteer_id)
    if volunteer is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Volunteer {volunteer_id} not found",
        )
    records = await dispatch_repo.get_history_for_volunteer(volunteer_id)
    return records


# ── Helpers ───────────────────────────────────────────────────────────────────

def _simple_geohash(lat: float, lng: float) -> tuple[str, str]:
    BASE32 = "0123456789bcdefghjkmnpqrstuvwxyz"
    bits = 0
    bit_count = 0
    even = True
    lat_range = [-90.0, 90.0]
    lng_range = [-180.0, 180.0]
    result = ""
    while len(result) < 5:
        if even:
            mid = (lng_range[0] + lng_range[1]) / 2
            if lng >= mid:
                bits = (bits << 1) | 1
                lng_range[0] = mid
            else:
                bits = bits << 1
                lng_range[1] = mid
        else:
            mid = (lat_range[0] + lat_range[1]) / 2
            if lat >= mid:
                bits = (bits << 1) | 1
                lat_range[0] = mid
            else:
                bits = bits << 1
                lat_range[1] = mid
        even = not even
        bit_count += 1
        if bit_count == 5:
            result += BASE32[bits]
            bits = 0
            bit_count = 0
    return result[:4], result[:5]