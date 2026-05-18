# SETU — AI-Powered Disaster Relief Coordination

> **"Setu" (सेतु) means "bridge" in Sanskrit — a bridge between people in crisis and the volunteers who reach them.**

SETU converts unstructured, multi-modal distress signals — voice messages, photos, handwritten forms, WhatsApp texts — into structured, prioritized, actionable **NeedCards**, and matches them to the right volunteers in real time.

Built for the **Gemma 4 Hackathon**. Powered by **Gemma 3 4B running locally via Ollama** — no API key required to run the full stack.

---

## Table of Contents

1. [What SETU Does](#what-setu-does)
2. [Architecture](#architecture)
3. [Tech Stack](#tech-stack)
4. [Project Structure](#project-structure)
5. [Quick Start — Local Setup](#quick-start--local-setup)
   - [Prerequisites](#prerequisites)
   - [1. Ollama + Gemma](#1-ollama--gemma)
   - [2. Firebase Setup](#2-firebase-setup)
   - [3. Backend](#3-backend)
   - [4. Frontend](#4-frontend)
6. [Environment Variables](#environment-variables)
7. [Demo Walkthrough](#demo-walkthrough)
8. [Running Tests](#running-tests)
9. [Optional: Cloud Deployment](#optional-cloud-deployment)
10. [How Gemma 4 Is Used](#how-gemma-4-is-used)

---

## What SETU Does

During a disaster, local NGOs are flooded with unstructured reports — a voice note from a field worker, a photo of a flooded road, a WhatsApp message from a concerned resident. SETU ingests all of it and turns it into coordinated action.

| Input | What SETU does | Output |
|---|---|---|
| Field worker types a report | Gemma extracts structured fields, geocodes location, scores urgency | NeedCard created in Firestore |
| Same situation reported twice | Hash + semantic dedup detects overlap, merges report counts | Single NeedCard (`report_count` incremented) |
| Voice message uploaded | Whisper transcribes locally → same extraction pipeline | NeedCard from speech |
| Photo uploaded | Gemma vision reads the image → extracts need information | NeedCard from image |
| WhatsApp message received | Twilio webhook → text/image/audio all handled | NeedCard via WhatsApp |
| Coordinator clicks Dispatch | Haversine distance + skill matching finds best volunteer, Gemma writes a WhatsApp-length brief | DispatchRecord + briefing |
| Post-crisis | Gemma writes a structured debrief from the NeedCard history | Debrief report |
| Before a crisis | Gemma reads Google News RSS for the region, predicts likely needs | Predictive NeedCards |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      INTAKE CHANNELS                         │
│   Text Form │ Voice (Whisper) │ Image (Gemma Vision) │ WA   │
└──────────────────────┬──────────────────────────────────────┘
                       │  IntakePayload (normalised)
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                     INTAKE SERVICE                           │
│  1. Gemma 4 extraction  (text → structured fields)           │
│  2. Nominatim geocoding (location_text → lat/lng)            │
│  3. Layer 1 dedup: SHA-256 hash match                        │
│  4. Layer 2 dedup: nomic-embed-text + cosine similarity      │
│  5. NeedCard assembly + Firestore write                      │
└──────────────────────┬──────────────────────────────────────┘
                       │  NeedCard (Firestore)
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                    DISPATCH ENGINE                           │
│  Haversine distance scoring + skill overlap scoring          │
│  → Best volunteer selected → DispatchRecord created          │
└──────────────────────┬──────────────────────────────────────┘
                       │  DispatchRecord (Firestore)
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                   BRIEF GENERATOR                            │
│  Gemma 4 writes a WhatsApp-length volunteer brief            │
│  with location, need summary, and urgency context            │
└─────────────────────────────────────────────────────────────┘
```

**LLM backend is a single env-var toggle:**
- `LLM_BACKEND=ollama` → Gemma 3 4B locally via Ollama (default, no API key)
- `LLM_BACKEND=gemini` → Gemini Flash via API (fallback)

---

## Tech Stack

| Layer | Technology |
|---|---|
| LLM | Gemma 3 4B via Ollama (local, offline) |
| Embeddings | nomic-embed-text via Ollama |
| Speech-to-text | faster-whisper (local, CPU) |
| Backend | FastAPI + Python 3.11 |
| Database | Firebase Firestore |
| Storage | Google Cloud Storage |
| Auth | Firebase Auth |
| Frontend | React + TypeScript + Vite |
| Geocoding | Nominatim / OpenStreetMap (free, no key) |
| WhatsApp | Twilio webhook |
| CI | GitHub Actions |
| Deploy | Google Cloud Run + Firebase Hosting |

---

## Project Structure

```
setu/
├── backend/
│   ├── app/
│   │   ├── core/           # config.py — all settings via env vars
│   │   ├── db/             # Firestore repos (needcard, volunteer, dispatch)
│   │   ├── models/         # Pydantic models
│   │   ├── prompts/        # Version-controlled LLM prompt files
│   │   ├── routers/        # FastAPI route handlers
│   │   │   └── channels/   # text, voice, image, whatsapp intake adapters
│   │   └── services/       # Core logic (intake, dispatch, brief, debrief,
│   │                       #   predictive, llm_client, whisper, ocr, geo)
│   ├── tests/              # pytest unit + integration tests + eval sets
│   ├── scripts/            # seed.py — populate Firestore with demo data
│   ├── Dockerfile
│   └── pyproject.toml
├── frontend/
│   ├── src/
│   │   ├── components/     # DebriefPanel, IntakePanel, NeedCardDetail, ...
│   │   ├── pages/          # LandingPage, CommandCentre, VolunteerPortal, ...
│   │   ├── sections/       # HomeSection, MapSection, NeedCardsSection, ...
│   │   ├── hooks/          # useIntake, useNeedCards, useDispatch, ...
│   │   └── lib/            # api.ts, firebase.ts, auth.tsx
│   ├── .env.example
│   └── vite.config.ts
├── infra/
│   ├── cloudrun/           # service.yaml for Cloud Run deploy
│   └── firebase/           # firestore.indexes.json
├── firestore.rules
├── firebase.json
├── .github/workflows/ci.yml
└── Makefile
```

---

## Quick Start — Local Setup

### Prerequisites

| Tool | Version | Install |
|---|---|---|
| Python | 3.11+ | [python.org](https://www.python.org/downloads/) |
| Node.js | 20+ | [nodejs.org](https://nodejs.org/) |
| Ollama | latest | [ollama.com](https://ollama.com) |
| Firebase CLI | latest | `npm install -g firebase-tools` |
| ffmpeg | any | `brew install ffmpeg` / `apt install ffmpeg` |

---

### 1. Ollama + Gemma

Install Ollama from [ollama.com](https://ollama.com), then pull the two models SETU needs:

```bash
ollama pull gemma3:4b          # the main LLM — ~2.5 GB
ollama pull nomic-embed-text   # embeddings for semantic dedup — ~270 MB
```

Verify Ollama is running:

```bash
ollama list
# should show both models
```

Ollama runs as a background service on `http://localhost:11434` by default. Leave it running while using SETU.

> **Hardware note:** Gemma 3 4B runs comfortably on 8 GB RAM (CPU only). Inference takes 3–10 seconds per call depending on your machine. If you have a GPU, Ollama will use it automatically and it'll be much faster.

---

### 2. Firebase Setup

SETU uses Firebase for auth and Firestore as its database. You need a free Firebase project.

**2a. Create a project**

1. Go to [console.firebase.google.com](https://console.firebase.google.com)
2. Click **Add project** → give it a name → create
3. Enable **Firestore Database** (start in test mode for local dev)
4. Enable **Authentication** → Sign-in method → **Email/Password**
5. Enable **Storage** (needed for image/audio uploads)

**2b. Get the service account key (backend)**

1. Firebase Console → Project Settings → **Service accounts**
2. Click **Generate new private key** → download the JSON file
3. Save it somewhere safe **outside** the repo (e.g. `~/setu-serviceaccount.json`)
4. Set `GOOGLE_APPLICATION_CREDENTIALS` in `backend/.env` to that path

**2c. Get the web app config (frontend)**

1. Firebase Console → Project Settings → **Your apps** → click **Add app** → Web
2. Register it (no need for Firebase Hosting here)
3. Copy the `firebaseConfig` object — you'll need those values for `frontend/.env`

**2d. Deploy Firestore indexes**

```bash
firebase login
firebase use --add   # select your project
firebase deploy --only firestore:indexes
```

---

### 3. Backend

```bash
# Clone and enter the repo
cd setu

# Create and activate a virtual environment
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate

# Install dependencies
pip install -e "backend/.[dev]"

# Also install ffmpeg Python bindings (required for Whisper)
# ffmpeg system package must already be installed (see Prerequisites)

# Set up environment variables
cp backend/.env.example backend/.env
# Edit backend/.env — fill in at minimum:
#   GOOGLE_APPLICATION_CREDENTIALS, FIREBASE_PROJECT_ID, GCS_BUCKET_NAME
# Everything else has sensible defaults for local dev

# (Optional) Seed Firestore with demo volunteers and NeedCards
python backend/scripts/seed.py

# Start the backend
make dev
# or directly:
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000 --app-dir backend
```

The API is now running at `http://localhost:8000`.

API docs are available at `http://localhost:8000/docs` when `DEBUG=true` in `.env`.

---

### 4. Frontend

```bash
# In a new terminal, from the repo root
cd frontend

# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit frontend/.env — fill in the VITE_FIREBASE_* values from step 2c
# Set VITE_SKIP_AUTH=true to bypass Firebase login during local dev/review

# Start the dev server
npm run dev
```

The frontend is now running at `http://localhost:5174`.

---

## Environment Variables

### Backend — `backend/.env`

| Variable | Required | Default | Description |
|---|---|---|---|
| `GOOGLE_APPLICATION_CREDENTIALS` | ✅ | — | Path to Firebase service account JSON |
| `FIREBASE_PROJECT_ID` | ✅ | — | Your Firebase project ID |
| `GCS_BUCKET_NAME` | ✅ | — | Firebase Storage bucket (usually `project-id.appspot.com`) |
| `LLM_BACKEND` | — | `ollama` | `ollama` (local Gemma) or `gemini` (API) |
| `OLLAMA_BASE_URL` | — | `http://localhost:11434` | Ollama server URL |
| `OLLAMA_MODEL` | — | `gemma3:4b` | Ollama model name |
| `OLLAMA_EMBED_MODEL` | — | `nomic-embed-text` | Embedding model |
| `GEMINI_API_KEY` | only if `LLM_BACKEND=gemini` | — | Google AI Studio API key |
| `WHISPER_MODE` | — | `local` | `local` (CPU) or `api` (OpenAI) |
| `WHISPER_MODEL` | — | `base` | `base` / `small` / `medium` / `large-v3` |
| `OPENAI_API_KEY` | only if `WHISPER_MODE=api` | — | OpenAI API key |
| `SECRET_KEY` | — | `change-me-in-production` | JWT signing secret |
| `TWILIO_ACCOUNT_SID` | only for WhatsApp channel | — | Twilio SID |
| `TWILIO_AUTH_TOKEN` | only for WhatsApp channel | — | Twilio auth token |
| `TWILIO_WHATSAPP_FROM` | only for WhatsApp channel | — | e.g. `whatsapp:+14155238886` |
| `DEBUG` | — | `false` | Enables `/docs` Swagger UI |

Copy `backend/.env.example` → `backend/.env` and fill in the three required values. Everything else works out of the box for local dev.

### Frontend — `frontend/.env`

| Variable | Required | Description |
|---|---|---|
| `VITE_API_BASE_URL` | — | Backend URL. Default: `http://localhost:8000/api/v1` |
| `VITE_FIREBASE_API_KEY` | ✅ | From Firebase Console → Project Settings → Web app |
| `VITE_FIREBASE_AUTH_DOMAIN` | ✅ | e.g. `your-project.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | ✅ | Your Firebase project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | ✅ | e.g. `your-project.appspot.com` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | ✅ | From Firebase web app config |
| `VITE_FIREBASE_APP_ID` | ✅ | From Firebase web app config |
| `VITE_GOOGLE_MAPS_KEY` | optional | Google Maps JS API key. Map tab shows a placeholder if omitted. |
| `VITE_SKIP_AUTH` | — | Set `true` to bypass Firebase login (dev/review mode) |

Copy `frontend/.env.example` → `frontend/.env` and fill in the `VITE_FIREBASE_*` values.

> **Reviewer tip:** Set `VITE_SKIP_AUTH=true` in `frontend/.env` to skip Firebase auth entirely. The app will show one-click login buttons for each role (NGO Admin, Volunteer, Super Admin) so you can explore every view without creating accounts.

---

## Demo Walkthrough

Once both servers are running:

1. Open `http://localhost:5174`
2. If `VITE_SKIP_AUTH=true` — click **"Login as NGO Admin"** on the landing page
3. You're in the **Command Centre** — the NGO dispatcher's view
4. Click **New Intake** → type a disaster report in plain language (e.g. _"Flooding near Shivaji Chowk, Ward 7, Pune. 3 families stranded, need boats and food."_)
5. SETU extracts structured fields, geocodes the location, and creates a NeedCard
6. Submit the same report again — SETU detects it as a duplicate and merges it
7. Click **Dispatch** on any NeedCard to match a volunteer and generate a brief
8. Switch to the **Volunteer view** (`/volunteer`) to see assigned tasks
9. Click **Predictive Scan** to run the news-driven pre-crisis analysis
10. Click **Debrief** on a resolved NeedCard to generate an after-action report

---

## Running Tests

```bash
# From repo root, with venv active
make test

# or directly
cd backend && pytest -v --tb=short
```

The test suite runs without Firestore or Ollama — all external dependencies are mocked. CI runs the same suite on every push via GitHub Actions.

To run the LLM eval sets (requires Ollama running):

```bash
python backend/tests/eval/run_extraction_eval.py
python backend/tests/eval/run_brief_eval.py
```

---

## Optional: Cloud Deployment

### Backend → Google Cloud Run

```bash
# Authenticate
gcloud auth login
gcloud config set project YOUR_PROJECT_ID

# Deploy (builds the Dockerfile, pushes to Cloud Run)
make deploy-backend
```

Set secrets via Cloud Run environment variables or Secret Manager (see `infra/cloudrun/service.yaml` for the full variable list).

> **Note:** Cloud Run runs the Dockerfile which uses CPU-only PyTorch and Whisper `base`. For Gemma on Cloud Run you would point `LLM_BACKEND=gemini` and set `GEMINI_API_KEY`, since Ollama can't run inside Cloud Run without a GPU instance. The local demo uses `LLM_BACKEND=ollama`.

### Frontend → Firebase Hosting

```bash
cd frontend && npm run build
firebase deploy --only hosting
```

Due to billing requirements for Cloud Run, a live hosted instance is not included; however, the system is fully reproducible locally with the provided setup

---

## How Gemma 4 Is Used

Every AI call in SETU is routed through a single `llm_client.py` module. Swapping `LLM_BACKEND` in `.env` toggles the entire stack with no code changes.

| Task | Prompt file | What Gemma does |
|---|---|---|
| Need extraction | `prompts/extraction_v1.txt` | Converts free-text/transcribed/OCR'd report into structured JSON (need type, location, urgency, affected count, tags) |
| Volunteer brief | `prompts/brief_v1.txt` | Writes a WhatsApp-length dispatch brief for the assigned volunteer |
| Post-crisis debrief | `prompts/debrief_v1.txt` | Generates a structured after-action report from the NeedCard history |
| Predictive NeedCards | `prompts/predictive_v1.txt` | Reads Google News RSS headlines for the region and predicts likely needs before they're reported |
| Semantic dedup | via `nomic-embed-text` | Embeds new reports and compares cosine similarity to existing NeedCards to catch duplicate reports that aren't byte-identical |
| Image OCR | `vision_chat()` in `llm_client.py` | Gemma 3 4B's native vision capability reads handwritten forms and field photos |

Prompts are plain `.txt` files in `backend/app/prompts/` — versioned, readable, and editable without touching code.