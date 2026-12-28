"""What KEEP has been doing, for the dashboard: reviews and their conflicts, commits, Claude calls, gaps, sync."""

import logging
from datetime import date, datetime, timedelta, timezone

from app.claude import today
from app.health_auditor import busy_files_without_decision
from app.sync import sync_check

log = logging.getLogger("keep.activity")
MAX_REVIEWS, MAX_COMMITS, USAGE_DAYS = 100, 30, 14


def iso_utc(at: datetime | None) -> str | None:
    if at is None:
        return None
    return (at if at.tzinfo else at.replace(tzinfo=timezone.utc)).isoformat()  # Mongo returns naive UTC


def review_row(doc: dict) -> dict:
    repo, number = doc["_id"].rsplit("#", 1)
    conflicts = doc.get("conflicts")
    if conflicts is None:  # reviewed before KEEP recorded outcomes: all we know is whether somebody answered
        outcome = "answered" if doc.get("resolved") else "open"
        conflicts = [{"id": i, "file": None, "outcome": outcome} for i in doc.get("last_conflicts", [])]
    return {"id": doc["_id"], "repo": repo, "number": int(number), "title": doc.get("title"), "url": doc.get("url"),
            "reviewed_at": iso_utc(doc.get("reviewed_at")), "conflicts": conflicts, "sample": doc.get("sample", False)}


def commit_row(doc: dict) -> dict:
    return {"id": doc["_id"], "authors": doc["authors"], "date": iso_utc(doc["date"]), "risk": doc["breaking_risk"],
            "summary": doc["summary"], "files": doc["added"] + doc["modified"] + doc["removed"],
            "sample": doc.get("sample", False)}


async def usage_by_day(db) -> list[dict]:
    last = date.fromisoformat(today())
    days = [(last - timedelta(days=n)).isoformat() for n in reversed(range(USAGE_DAYS))]
    calls = {doc["_id"]: doc.get("calls", 0) async for doc in db.usage.find({"_id": {"$in": days}})}
    return [{"date": day, "calls": calls.get(day, 0)} for day in days]


async def out_of_step(db, driver) -> int | None:
    """How many decisions differ between the two databases. None: the graph database did not answer."""
    try:
        report = await sync_check(db, driver)
    except Exception as e:
        log.warning("Sync check failed: %s", e)
        return None
    return len({*report.only_in_mongo, *report.only_in_neo4j, *report.needs_sync})


async def activity(db, driver) -> dict:
    # reviewed_at is missing when a PR got a keep: reply but was never reviewed
    reviews = [review_row(d) async for d in db.pr_reviews.find({}) if d.get("reviewed_at")]
    ledger = [d async for d in db.commit_ledger.find({})]
    commits = [commit_row(d) for d in ledger]
    reviews.sort(key=lambda r: r["reviewed_at"], reverse=True)
    commits.sort(key=lambda c: c["date"], reverse=True)
    governed = {f async for d in db.decisions.find({"status": "active"}) for f in d.get("files", [])}
    return {
        "reviews": reviews[:MAX_REVIEWS],
        "commits": commits[:MAX_COMMITS],
        "usage": await usage_by_day(db),
        "gaps": [{"file": f, "commits": n} for f, n in busy_files_without_decision(ledger, governed)],
        "out_of_step": await out_of_step(db, driver),
    }
