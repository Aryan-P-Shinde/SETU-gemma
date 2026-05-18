"""
news_fetcher.py — Fetch recent news articles for a region.

Uses Google News RSS — free, no API key, no rate limits for reasonable usage.
Returns a list of normalised article dicts ready for the predictive prompt.

Usage:
    articles = await fetch_news(region="Mumbai", max_articles=20)

Each article dict:
    {
        "title": str,
        "summary": str,       # first 400 chars of description
        "source": str,        # publisher name
        "published": str,     # ISO8601
        "url": str,
    }
"""

import asyncio
import logging
import re
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Optional
from xml.etree import ElementTree

import httpx

logger = logging.getLogger(__name__)

# Google News RSS — no auth, no key, works globally
# q= accepts any search query, hl= language, gl= country, ceid= locale
GNEWS_RSS = "https://news.google.com/rss/search"

# Topics relevant to NGO intervention — not just disasters
NGO_TOPIC_SUFFIXES = [
    "water shortage",
    "food shortage",
    "hospital",
    "medical camp",
    "eviction",
    "displacement",
    "sanitation",
    "malnutrition",
    "drug shortage",
    "flood",
    "fire",
    "shelter",
    "relief",
]


async def fetch_news(
    region: str,
    max_articles: int = 25,
    language: str = "en",
    country: str = "IN",
    extra_queries: Optional[list[str]] = None,
) -> list[dict]:
    """
    Fetch recent news articles relevant to NGO work in a region.

    Runs multiple topic queries in parallel and deduplicates by title.
    Falls back to a broad region query if topic queries return nothing.

    Args:
        region:        Geographic region name, e.g. "Mumbai", "Assam", "Dharavi"
        max_articles:  Cap on total articles returned
        language:      RSS language code (default: en)
        country:       Country code for locale (default: IN)
        extra_queries: Optional additional search terms to add alongside topics

    Returns list of article dicts. Empty list on complete failure — never raises.
    """
    queries = _build_queries(region, extra_queries)

    async with httpx.AsyncClient(
        timeout=15.0,
        headers={"User-Agent": "Mozilla/5.0 (compatible; SETU-NGO/2.0)"},
        follow_redirects=True,
    ) as client:
        tasks = [
            _fetch_rss(client, q, language, country)
            for q in queries
        ]
        results = await asyncio.gather(*tasks, return_exceptions=True)

    articles = []
    seen_titles: set[str] = set()

    for result in results:
        if isinstance(result, Exception):
            logger.debug(f"News fetch error (non-fatal): {result}")
            continue
        for article in result:
            key = _normalise_title(article["title"])
            if key not in seen_titles:
                seen_titles.add(key)
                articles.append(article)

    # Sort by published date descending, newest first
    articles.sort(key=lambda a: a.get("published", ""), reverse=True)

    if not articles:
        logger.warning(f"No news articles fetched for region={region!r}")
    else:
        logger.info(f"Fetched {len(articles)} unique articles for region={region!r}")

    return articles[:max_articles]


# ── Helpers ───────────────────────────────────────────────────────────────────

def _build_queries(region: str, extra_queries: Optional[list[str]]) -> list[str]:
    """Build search query list — region + each topic suffix."""
    base_queries = [f"{region} {topic}" for topic in NGO_TOPIC_SUFFIXES]
    # Always include a broad region query to catch unexpected situations
    base_queries.append(region)
    if extra_queries:
        base_queries.extend(f"{region} {q}" for q in extra_queries)
    return base_queries


async def _fetch_rss(
    client: httpx.AsyncClient,
    query: str,
    language: str,
    country: str,
) -> list[dict]:
    """Fetch one Google News RSS query and parse items."""
    params = {
        "q": query,
        "hl": language,
        "gl": country,
        "ceid": f"{country}:{language}",
    }
    try:
        resp = await client.get(GNEWS_RSS, params=params)
        resp.raise_for_status()
        return _parse_rss(resp.text)
    except Exception as e:
        logger.debug(f"RSS fetch failed for query={query!r}: {e}")
        return []


def _parse_rss(xml_text: str) -> list[dict]:
    """Parse Google News RSS XML into article dicts."""
    articles = []
    try:
        root = ElementTree.fromstring(xml_text)
        channel = root.find("channel")
        if channel is None:
            return []

        for item in channel.findall("item"):
            title = _text(item, "title")
            if not title:
                continue

            # Clean Google News title — often "Headline - Source Name"
            source = ""
            if " - " in title:
                parts = title.rsplit(" - ", 1)
                title = parts[0].strip()
                source = parts[1].strip()

            description = _text(item, "description") or ""
            # Strip HTML tags from description
            description = re.sub(r"<[^>]+>", " ", description).strip()
            description = re.sub(r"\s+", " ", description)

            pub_date = _text(item, "pubDate") or ""
            published = ""
            if pub_date:
                try:
                    published = parsedate_to_datetime(pub_date).isoformat()
                except Exception:
                    published = ""

            articles.append({
                "title": title,
                "summary": description[:400],
                "source": source,
                "published": published,
                "url": _text(item, "link") or "",
            })

    except ElementTree.ParseError as e:
        logger.debug(f"RSS parse error: {e}")

    return articles


def _text(element, tag: str) -> str:
    el = element.find(tag)
    return el.text.strip() if el is not None and el.text else ""


def _normalise_title(title: str) -> str:
    """Lowercase + strip punctuation for dedup key."""
    return re.sub(r"[^a-z0-9 ]", "", title.lower()).strip()