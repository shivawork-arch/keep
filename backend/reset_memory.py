"""DEV ONLY: wipe KEEP memory (MongoDB + Neo4j), then optionally load a seed file.

Seeding goes through the normal save functions, so seeded records get IDs, vectors and graph
links exactly like real ones. The daily Claude usage counter and the health-report issue are kept.

Usage (from backend/, venv on):
    python reset_memory.py                         # wipe only
    python reset_memory.py ..\\scripts\\seed.json    # wipe, then seed

Seed file: either a list of decisions, or an object with "decisions", "links" ([from, to]), "supersedes" ([old, new]),
"patterns", "incidents", "reviews" and "commits". The last three are always stored as sample data, dated `days_ago`.
"""

import asyncio
import json
import sys
from datetime import datetime, timedelta, timezone

from neo4j import AsyncGraphDatabase
from pymongo import AsyncMongoClient

from app.config import Settings
from app.commit_keeper import LedgerEntry, save_commit
from app.embeddings import Embedder
from app.incident_linker import save_incident
from app.models import DecisionIn
from app.patterns import PatternIn, save_pattern
from app.store import ensure_schema, link_decisions, save_decision, supersede

WIPE = ("decisions", "counters", "pr_reviews", "pr_extractions", "patterns", "incidents", "commit_ledger")


SAMPLE_REPO = "keep-demo/shop"  # not a real repository, so sample PR numbers never meet real ones


async def load(db, driver, embedder, seed: dict) -> None:
    now = datetime.now(timezone.utc)
    for item in seed.get("decisions", []):
        d = await save_decision(db, driver, embedder, DecisionIn(**item))
        print(f"  {d.id}  {d.title}" + ("  (needs_sync!)" if d.needs_sync else ""))
    for source, target in seed.get("links", []):
        await link_decisions(db, driver, source, target)
        print(f"  {source} depends on {target}")
    for old, new in seed.get("supersedes", []):
        await supersede(db, driver, old, new)
        print(f"  {new} replaces {old}")
    for item in seed.get("patterns", []):
        p = await save_pattern(db, driver, PatternIn(**item))
        print(f"  {p.id}  {p.rule}")
    for item in seed.get("incidents", []):
        await save_incident(db, driver, source=f"{SAMPLE_REPO}#{item['number']}", title=item["title"], url=None,
                            created_at=now - timedelta(days=item["days_ago"]), decisions=item["decisions"],
                            suspects=[], summary=item["summary"], sample=True)
    for item in seed.get("reviews", []):
        still_open = [c["id"] for c in item["conflicts"] if c["outcome"] == "open"]
        # followed_up: Follow-Up must not look for this pull request on GitHub
        await db.pr_reviews.insert_one({
            "_id": f"{SAMPLE_REPO}#{item['number']}", "title": item["title"], "url": None, "files": [],
            "reviewed_at": now - timedelta(days=item["days_ago"]), "conflicts": item["conflicts"],
            "last_conflicts": still_open, "resolved": not still_open, "followed_up": True, "sample": True})
    for item in seed.get("commits", []):
        await save_commit(db, driver, LedgerEntry(
            id=item["sha"][:7], sha=item["sha"], repo=SAMPLE_REPO, branch="main", authors=[item["author"]],
            date=now - timedelta(days=item["days_ago"]), messages=[item["summary"]], added=[], modified=item["files"],
            removed=[], domains=[], breaking_risk=item["risk"], summary=item["summary"], summary_by="sample", sample=True))
    print("Seeded " + ", ".join(f"{len(rows)} {name}" for name, rows in seed.items()) + ".")


async def main(seed_file: str | None):
    s = Settings()
    mongo = AsyncMongoClient(s.mongo_uri)
    db = mongo["keep"]
    driver = AsyncGraphDatabase.driver(s.neo4j_uri, auth=(s.neo4j_user, s.neo4j_password))
    embedder = Embedder(s.ollama_url, s.embed_model, s.embed_dim)
    try:
        for name in WIPE:
            await db[name].delete_many({})
        await driver.execute_query("MATCH (n) DETACH DELETE n")
        await ensure_schema(driver, s.embed_dim)
        print("Memory wiped.")
        if not seed_file:
            return
        with open(seed_file, encoding="utf-8") as f:
            seed = json.load(f)
        await load(db, driver, embedder, seed if isinstance(seed, dict) else {"decisions": seed})
    finally:
        await embedder.close()
        await driver.close()
        await mongo.close()


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else None))
