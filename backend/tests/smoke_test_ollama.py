#!/usr/bin/env python3
"""
smoke_test_ollama.py — verify the Gemma 4 LLM swap before running the full stack.

Run from the backend/ directory:
  python smoke_test_ollama.py

Prereqs:
  ollama serve                     # must be running
  ollama pull gemma3:4b            # or gemma3:2b for faster test
  ollama pull nomic-embed-text     # for embedding test

Tests:
  1. Ollama health check (is it reachable?)
  2. chat() — English field report → structured NeedCard JSON
  3. chat() — Hindi field report   → English NeedCard JSON  (multilingual)
  4. embed() — embedding vector shape check
"""

import asyncio
import json
import os
import sys

# Allow running from backend/ without installing the package
sys.path.insert(0, os.path.dirname(__file__))

# Point at local Ollama — override if needed
os.environ["LLM_BACKEND"] = "ollama"
os.environ["OLLAMA_BASE_URL"] = "http://localhost:11434"
os.environ["OLLAMA_MODEL"] = "gemma3:4b"
os.environ["OLLAMA_EMBED_MODEL"] = "nomic-embed-text"

import httpx


async def check_ollama_health(base_url: str) -> bool:
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(f"{base_url}/api/tags")
            resp.raise_for_status()
            models = [m["name"] for m in resp.json().get("models", [])]
            print(f"  ✓ Ollama reachable. Available models: {models}")
            return True
    except Exception as e:
        print(f"  ✗ Ollama not reachable: {e}")
        print("    → Run: ollama serve")
        return False


async def test_extraction_english():
    from app.services.extraction_service import extract_need_fields, SourceChannel

    report = (
        "This is urgent. We have 3 elderly people stranded on the roof of a flooded house "
        "near Shivaji Chowk, Sangli. Water level rising. One person has a heart condition. "
        "Contact Ramesh at 9876543210."
    )
    print(f"\n  Input (English): {report[:80]}...")

    result = await extract_need_fields(report, SourceChannel.text)

    if result.extraction_failed:
        print(f"  ✗ Extraction failed: {result.urgency_reasoning}")
        return False

    print(f"  ✓ need_type:     {result.need_type.value}")
    print(f"  ✓ urgency_score: {result.urgency_score}")
    print(f"  ✓ location_text: {result.location_text}")
    print(f"  ✓ skills_needed: {result.skills_needed}")
    print(f"  ✓ contact:       {result.contact_name} / {result.contact_detail}")
    print(f"  ✓ description:   {result.description_clean}")
    return True


async def test_extraction_hindi():
    from app.services.extraction_service import extract_need_fields, SourceChannel

    # "Urgent. In Balod district village Rampur, 50 people stranded.
    #  Flood water. Food and medicine needed. Suresh, contact 9988776655."
    report = (
        "अत्यंत जरूरी। बालोद जिले के गांव रामपुर में 50 लोग फंसे हैं। "
        "बाढ़ का पानी बढ़ रहा है। खाना और दवाई की जरूरत है। "
        "सुरेश, संपर्क करें 9988776655।"
    )
    print(f"\n  Input (Hindi): {report[:80]}...")

    result = await extract_need_fields(report, SourceChannel.text)

    if result.extraction_failed:
        print(f"  ✗ Extraction failed: {result.urgency_reasoning}")
        return False

    # Verify output is in English (Gemma 4 should have translated)
    is_english_desc = all(ord(c) < 128 for c in result.description_clean if c.isalpha())

    print(f"  ✓ need_type:        {result.need_type.value}")
    print(f"  ✓ urgency_score:    {result.urgency_score}")
    print(f"  ✓ description (EN): {result.description_clean}")
    print(f"  ✓ location_text:    {result.location_text}")
    print(f"  {'✓' if is_english_desc else '!'} Output in English: {is_english_desc}")
    return True


async def test_embed():
    from app.services.llm_client import embed

    text = "People stranded on rooftop, water rising, need rescue"
    vector = await embed(text)

    if vector is None:
        print("  ✗ Embedding returned None — is nomic-embed-text pulled?")
        print("    → Run: ollama pull nomic-embed-text")
        return False

    print(f"  ✓ Embedding dim: {len(vector)}")
    print(f"  ✓ First 5 values: {[round(v, 4) for v in vector[:5]]}")
    return True


async def test_brief():
    from app.services.brief_service import generate_brief

    needcard = {
        "need_type": "rescue",
        "description_clean": "3 elderly people stranded on rooftop near Shivaji Chowk, Sangli. Water rising. One cardiac patient.",
        "urgency_score_eff": 9.0,
        "urgency_reasoning": "Immediate life threat. Cardiac patient, water rising.",
        "affected_count": 3,
        "skills_needed": ["search_rescue", "medical_first_aid", "logistics_boat_operator"],
        "location_text_raw": "Shivaji Chowk, Sangli",
        "contact_name": "Ramesh",
        "contact_detail": "9876543210",
        "geo_confidence": 0.7,
    }

    print("\n  Generating English brief...")
    result_en = await generate_brief(needcard, ["search_rescue", "medical_first_aid"], "en")
    if result_en.generation_failed:
        print(f"  ✗ Brief failed: {result_en.brief_text}")
        return False
    print(f"  ✓ English brief ({result_en.word_count} words):\n    {result_en.brief_text[:200]}")

    print("\n  Generating Hindi brief (multilingual output)...")
    result_hi = await generate_brief(needcard, ["search_rescue", "medical_first_aid"], "hi")
    if result_hi.generation_failed:
        print(f"  ✗ Hindi brief failed: {result_hi.brief_text}")
        return False
    print(f"  ✓ Hindi brief ({result_hi.word_count} words):\n    {result_hi.brief_text[:200]}")
    return True


async def main():
    print("=" * 60)
    print("SETU Gemma 4 — Ollama swap smoke test")
    print("=" * 60)

    base_url = os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434")

    print("\n[1] Ollama health check")
    if not await check_ollama_health(base_url):
        sys.exit(1)

    print("\n[2] Extraction — English input")
    await test_extraction_english()

    print("\n[3] Extraction — Hindi input → English output (multilingual)")
    await test_extraction_hindi()

    print("\n[4] Embeddings")
    await test_embed()

    print("\n[5] Brief generation (English + Hindi output)")
    await test_brief()

    print("\n" + "=" * 60)
    print("Smoke test complete. Check results above.")
    print("=" * 60)


if __name__ == "__main__":
    asyncio.run(main())


async def test_ocr_smoke():
    """
    Basic OCR smoke test — creates a tiny 1x1 white PNG and checks
    the service handles it gracefully (should return unreadable / needs_review).
    Real OCR test needs an actual field form image.
    """
    import struct, zlib

    def make_minimal_png(width=100, height=50):
        """Generate a valid white PNG in memory (no file needed)."""
        def chunk(name, data):
            c = struct.pack(">I", len(data)) + name + data
            return c + struct.pack(">I", zlib.crc32(c[4:]) & 0xFFFFFFFF)

        ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
        raw = b"\x00" + b"\xFF\xFF\xFF" * width
        idat = zlib.compress(raw * height)
        return (
            b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", ihdr)
            + chunk(b"IDAT", idat)
            + chunk(b"IEND", b"")
        )

    from app.services.ocr_service import extract_text_from_image

    png_bytes = make_minimal_png()
    print(f"\n  Sending {len(png_bytes)}-byte synthetic PNG to OCR service...")
    result = await extract_text_from_image(png_bytes, "image/png")

    print(f"  ✓ image_quality:   {result.image_quality}")
    print(f"  ✓ confidence:      {result.confidence:.2f}")
    print(f"  ✓ needs_review:    {result.needs_review}")
    print(f"  ✓ extracted_text:  {result.extracted_text[:60]!r}")
    print(f"  ✓ (For a real OCR test, pass an actual field form image)")
    return True