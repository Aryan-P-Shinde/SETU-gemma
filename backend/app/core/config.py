from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    PROJECT_NAME: str = "SETU — Gemma 4 Edition"
    VERSION: str = "2.0.0"
    DEBUG: bool = False

    # Firebase / GCP
    GOOGLE_APPLICATION_CREDENTIALS: str = ""
    FIREBASE_PROJECT_ID: str = ""
    GCS_BUCKET_NAME: str = ""

    # ── LLM backend ────────────────────────────────────────────────────────────
    # "ollama"  → local Gemma 4 via Ollama (default for hackathon / offline demo)
    # "gemini"  → Gemini API (original Solution Challenge stack, kept for fallback)
    LLM_BACKEND: str = "ollama"

    # Ollama
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "gemma3:4b"          # E4B — best quality on Ryzen 7730U
    OLLAMA_EMBED_MODEL: str = "nomic-embed-text"   # replaces gemini-embedding-001
    OLLAMA_TIMEOUT_S: float = 60.0           # local inference is slower than API

    # Gemini (kept so you can switch back without code changes)
    GEMINI_API_KEY: str = ""

    # Groq (demo fallback — llama-3.3-70b — only used if Gemini rate-limits)
    GROQ_API_KEY: str = ""

    # OpenAI (Whisper API — only used when whisper_mode=api)
    OPENAI_API_KEY: str = ""

    # Whisper
    whisper_mode: str = "local"    # "local" = faster-whisper on CPU; "api" = OpenAI
    whisper_model: str = "base"

    # Twilio (WhatsApp channel — Phase 5B)
    TWILIO_ACCOUNT_SID: str = ""
    TWILIO_AUTH_TOKEN: str = ""
    TWILIO_WHATSAPP_FROM: str = ""   # e.g. whatsapp:+14155238886

    # Auth
    SECRET_KEY: str = "change-me-in-production"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 1 day

    # CORS
    ALLOWED_ORIGINS: list[str] = ["http://localhost:5174", "http://localhost:3000"]


settings = Settings()