"""
llm_client.py — unified LLM client for SETU Gemma 4 edition.

Single module that all services import instead of calling Gemini directly.
Routes every call to either:
  • Ollama + Gemma 4 E4B  (LLM_BACKEND=ollama, default — offline, no API key)
  • Gemini Flash          (LLM_BACKEND=gemini  — original Solution Challenge stack)

Why a single client module:
  - One swap (env var) toggles the entire stack.
  - Ollama uses the OpenAI-compatible /v1/chat/completions endpoint,
    so the payload shape is almost identical to Groq — minimal branching.
  - Embedding calls are also routed here (nomic-embed-text vs gemini-embedding-001).

Public API (all async):
  chat(system, user, temperature, max_tokens) → str
  embed(text)                                  → list[float] | None
  vision_chat(system, user, image_b64)         → str   (for OCR)
"""

import logging
from typing import Optional

import httpx

logger = logging.getLogger(__name__)


# ── Timeouts ──────────────────────────────────────────────────────────────────

def _get_settings():
    from app.core.config import settings
    return settings


# ─────────────────────────────────────────────────────────────────────────────
# chat()
# ─────────────────────────────────────────────────────────────────────────────

async def chat(
    system: str,
    user: str,
    temperature: float = 0.1,
    max_tokens: int = 1024,
) -> str:
    """
    Send a system + user message pair to the configured LLM backend.
    Returns the model's text response.
    Raises on HTTP / parse errors (caller handles retries).
    """
    s = _get_settings()
    if s.LLM_BACKEND == "ollama":
        return await _ollama_chat(system, user, temperature, max_tokens, s)
    return await _gemini_chat(system, user, temperature, max_tokens, s)


# ─────────────────────────────────────────────────────────────────────────────
# embed()
# ─────────────────────────────────────────────────────────────────────────────

async def embed(text: str) -> Optional[list[float]]:
    """
    Embed text using the configured backend.
    Returns a float vector, or None on failure (non-fatal — dedup degrades gracefully).
    """
    s = _get_settings()
    if s.LLM_BACKEND == "ollama":
        return await _ollama_embed(text, s)
    return await _gemini_embed(text, s)


# ─────────────────────────────────────────────────────────────────────────────
# vision_chat()
# ─────────────────────────────────────────────────────────────────────────────

async def vision_chat(
    system: str,
    user: str,
    image_b64: str,
    temperature: float = 0.1,
    max_tokens: int = 1024,
) -> str:
    """
    Multimodal chat — text + image.
    Gemma 4 E4B supports vision natively via Ollama.
    Falls back to Gemini Vision if backend=gemini.
    """
    s = _get_settings()
    if s.LLM_BACKEND == "ollama":
        return await _ollama_vision_chat(system, user, image_b64, temperature, max_tokens, s)
    return await _gemini_vision_chat(system, user, image_b64, temperature, max_tokens, s)


# ─────────────────────────────────────────────────────────────────────────────
# Ollama implementations
# ─────────────────────────────────────────────────────────────────────────────

async def _ollama_chat(system, user, temperature, max_tokens, s) -> str:
    """
    Ollama OpenAI-compatible endpoint: POST /v1/chat/completions
    Gemma 4 chat template handles system role correctly.
    """
    url = f"{s.OLLAMA_BASE_URL}/v1/chat/completions"
    payload = {
        "model": s.OLLAMA_MODEL,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user",   "content": user},
        ],
        "stream": False,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    async with httpx.AsyncClient(timeout=s.OLLAMA_TIMEOUT_S) as client:
        resp = await client.post(url, json=payload)
        resp.raise_for_status()

    data = resp.json()
    try:
        return data["choices"][0]["message"]["content"]
    except (KeyError, IndexError) as e:
        raise ValueError(f"Unexpected Ollama response shape: {data}") from e


async def _ollama_embed(text: str, s) -> Optional[list[float]]:
    """
    Ollama embeddings endpoint: POST /api/embeddings
    Uses nomic-embed-text (768-dim, excellent multilingual coverage).
    """
    url = f"{s.OLLAMA_BASE_URL}/api/embeddings"
    payload = {
        "model": s.OLLAMA_EMBED_MODEL,
        "prompt": text[:2000],  # match Gemini truncation
    }
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
        return resp.json()["embedding"]
    except Exception as e:
        logger.warning(f"Ollama embed failed: {e}")
        return None


async def _ollama_vision_chat(system, user, image_b64, temperature, max_tokens, s) -> str:
    """
    Ollama multimodal: images are passed as base64 strings in the message.
    Gemma 4 multimodal works natively with this format.

    NOTE: uses the native /api/chat endpoint (not /v1/chat/completions)
    because the OpenAI-compat endpoint doesn't yet support images in Ollama.
    """
    url = f"{s.OLLAMA_BASE_URL}/api/chat"
    payload = {
        "model": s.OLLAMA_MODEL,
        "messages": [
            {"role": "system", "content": system},
            {
                "role": "user",
                "content": user,
                "images": [image_b64],  # Ollama native image format
            },
        ],
        "stream": False,
        "options": {
            "temperature": temperature,
            "num_predict": max_tokens,
        },
    }
    async with httpx.AsyncClient(timeout=s.OLLAMA_TIMEOUT_S) as client:
        resp = await client.post(url, json=payload)
        resp.raise_for_status()

    data = resp.json()
    try:
        return data["message"]["content"]
    except (KeyError, IndexError) as e:
        raise ValueError(f"Unexpected Ollama vision response shape: {data}") from e


# ─────────────────────────────────────────────────────────────────────────────
# Gemini implementations  (preserved — switch LLM_BACKEND=gemini to use)
# ─────────────────────────────────────────────────────────────────────────────

_GEMINI_FLASH = "gemini-2.0-flash"
_GEMINI_EMBED = "gemini-embedding-001"
_GEMINI_BASE  = "https://generativelanguage.googleapis.com/v1beta/models"
_GEMINI_TIMEOUT = 15.0


async def _gemini_chat(system, user, temperature, max_tokens, s) -> str:
    if not s.GEMINI_API_KEY:
        raise RuntimeError("GEMINI_API_KEY not set and LLM_BACKEND=gemini")
    payload = {
        "system_instruction": {"parts": [{"text": system}]},
        "contents": [{"role": "user", "parts": [{"text": user}]}],
        "generationConfig": {
            "temperature": temperature,
            "topP": 0.95,
            "maxOutputTokens": max_tokens,
        },
    }
    url = f"{_GEMINI_BASE}/{_GEMINI_FLASH}:generateContent?key={s.GEMINI_API_KEY}"
    async with httpx.AsyncClient(timeout=_GEMINI_TIMEOUT) as client:
        resp = await client.post(url, json=payload)
        resp.raise_for_status()
    data = resp.json()
    try:
        return data["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError) as e:
        raise ValueError(f"Unexpected Gemini response shape: {data}") from e


async def _gemini_embed(text: str, s) -> Optional[list[float]]:
    if not s.GEMINI_API_KEY:
        return None
    url = f"{_GEMINI_BASE}/{_GEMINI_EMBED}:embedContent?key={s.GEMINI_API_KEY}"
    payload = {
        "model": f"models/{_GEMINI_EMBED}",
        "content": {"parts": [{"text": text[:2000]}]},
        "taskType": "SEMANTIC_SIMILARITY",
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
        return resp.json()["embedding"]["values"]
    except Exception as e:
        logger.warning(f"Gemini embed failed: {e}")
        return None


async def _gemini_vision_chat(system, user, image_b64, temperature, max_tokens, s) -> str:
    if not s.GEMINI_API_KEY:
        raise RuntimeError("GEMINI_API_KEY not set and LLM_BACKEND=gemini")
    payload = {
        "system_instruction": {"parts": [{"text": system}]},
        "contents": [
            {
                "role": "user",
                "parts": [
                    {"inline_data": {"mime_type": "image/jpeg", "data": image_b64}},
                    {"text": user},
                ],
            }
        ],
        "generationConfig": {
            "temperature": temperature,
            "maxOutputTokens": max_tokens,
        },
    }
    gemini_vision_model = "gemini-2.0-flash"
    url = f"{_GEMINI_BASE}/{gemini_vision_model}:generateContent?key={s.GEMINI_API_KEY}"
    async with httpx.AsyncClient(timeout=_GEMINI_TIMEOUT) as client:
        resp = await client.post(url, json=payload)
        resp.raise_for_status()
    data = resp.json()
    try:
        return data["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError) as e:
        raise ValueError(f"Unexpected Gemini Vision response shape: {data}") from e