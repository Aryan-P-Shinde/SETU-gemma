from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.routers import health, brief, needcards, dispatch, volunteers, users, events, predictive
from app.routers.channels import text_channel, voice_channel, image_channel, whatsapp_channel


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    docs_url="/docs" if settings.DEBUG else None,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Core ──────────────────────────────────────────────────────────────────────
app.include_router(health.router,      prefix="/api/v1")
app.include_router(users.router,       prefix="/api/v1")
app.include_router(brief.router,       prefix="/api/v1")
app.include_router(needcards.router,   prefix="/api/v1")
app.include_router(dispatch.router,    prefix="/api/v1")
app.include_router(volunteers.router,  prefix="/api/v1")

# ── Intake channels ───────────────────────────────────────────────────────────
app.include_router(text_channel.router,      prefix="/api/v1")
app.include_router(voice_channel.router,     prefix="/api/v1")
app.include_router(image_channel.router,     prefix="/api/v1")
app.include_router(whatsapp_channel.router,  prefix="/api/v1")

# ── Step 5A — post-crisis debrief ─────────────────────────────────────────────
app.include_router(events.router,      prefix="/api/v1")

# ── Step 5B — predictive NeedCards ───────────────────────────────────────────
app.include_router(predictive.router,  prefix="/api/v1")