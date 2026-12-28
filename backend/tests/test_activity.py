"""The dashboard's activity feed, conflict outcomes, and loading the sample data."""

import asyncio
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

import reset_memory
from app.activity import USAGE_DAYS, activity
from app.claude import today
from app.follow_up import follow_up
from app.graph import graph
from app.reviews import conflicts_after_review, keep_on_purpose
from app.store import get_decision
from tests.fakes import FakeDB, FakeDriver, FakeEmbedder

SEED = json.loads((Path(__file__).parents[2] / "scripts" / "seed.json").read_text(encoding="utf-8"))


def run(c):
    return asyncio.run(c)


def conflict(decision, file, outcome="open"):
    return {"id": decision, "file": file, "outcome": outcome}


@pytest.fixture
def sample():
    db, driver = FakeDB(), FakeDriver()
    run(reset_memory.load(db, driver, FakeEmbedder(), SEED))
    return db, driver


# ---------- what became of a conflict ----------

def test_first_review_opens_conflicts():
    assert conflicts_after_review([], [("D1", "a.py"), ("D1", "a.py")], {"a.py"}, {"a.py"}) == [conflict("D1", "a.py")]


def test_conflict_is_fixed_when_its_file_is_checked_again_and_clean():
    assert conflicts_after_review([conflict("D1", "a.py")], [], {"a.py"}, {"a.py"}) == [conflict("D1", "a.py", "fixed")]


def test_conflict_stays_open_when_only_another_file_was_checked():
    before = [conflict("D1", "a.py")]
    assert conflicts_after_review(before, [], {"b.py"}, {"a.py", "b.py"}) == before


def test_conflict_is_fixed_when_its_file_left_the_pull_request():
    assert conflicts_after_review([conflict("D1", "a.py")], [], {"b.py"}, {"b.py"}) == [conflict("D1", "a.py", "fixed")]


def test_conflict_that_comes_back_is_open_again():
    after = conflicts_after_review([conflict("D1", "a.py", "fixed")], [("D1", "a.py")], {"a.py"}, {"a.py"})
    assert after == [conflict("D1", "a.py")]


def test_kept_conflict_stays_kept_after_a_clean_push():
    kept = keep_on_purpose([conflict("D1", "a.py"), conflict("D2", "a.py")], {"D1"})
    after = conflicts_after_review(kept, [], {"a.py"}, {"a.py"})
    assert [c["outcome"] for c in after] == ["kept", "fixed"]


# ---------- the feed ----------

def test_activity_of_an_empty_memory():
    a = run(activity(FakeDB(), FakeDriver()))
    assert (a["reviews"], a["commits"], a["gaps"], a["out_of_step"]) == ([], [], [], 0)
    assert len(a["usage"]) == USAGE_DAYS and a["usage"][-1] == {"date": today(), "calls": 0}


def test_activity_survives_the_graph_database_being_down():
    assert run(activity(FakeDB(), FakeDriver(fail=True)))["out_of_step"] is None


def test_reviews_from_before_outcomes_were_recorded():
    db, at = FakeDB(), datetime(2026, 12, 1, 9)  # Mongo returns times without a zone
    db.pr_reviews.docs = {
        "o/r#1": {"_id": "o/r#1", "last_conflicts": ["KEEP-D-001"], "resolved": True, "reviewed_at": at},
        "o/r#2": {"_id": "o/r#2", "last_conflicts": ["KEEP-D-001"], "resolved": False, "reviewed_at": at + timedelta(days=1)},
        "o/r#3": {"_id": "o/r#3", "resolved": True},  # a keep: reply on a PR that was never reviewed
    }
    rows = run(activity(db, FakeDriver()))["reviews"]
    assert [(r["number"], r["title"], r["conflicts"][0]["outcome"]) for r in rows] == [(2, None, "open"), (1, None, "answered")]
    assert rows[0]["reviewed_at"] == "2026-12-02T09:00:00+00:00"


def test_busiest_files_without_a_decision_come_first(sample):
    gaps = run(activity(*sample))["gaps"]
    assert [g["file"] for g in gaps[:2]] == ["src/orders/invoice.py", "src/cart/basket.py"]
    assert gaps[0]["commits"] >= gaps[1]["commits"]


# ---------- the sample data ----------

def test_everything_seeded_is_marked_as_sample_data(sample):
    a, g = run(activity(*sample)), run(graph(sample[0]))
    made_up = a["reviews"] + a["commits"] + [n for n in g["nodes"] if n["kind"] in ("decision", "incident")]
    assert len(made_up) == sum(len(SEED[k]) for k in ("reviews", "commits", "decisions", "incidents"))
    assert all(row["sample"] for row in made_up)


def test_sample_records_agree_with_each_other(sample):
    db, _ = sample
    ids = set(db.decisions.docs)
    conflicts = [c for r in SEED["reviews"] for c in r["conflicts"]]
    assert {c["id"] for c in conflicts} | {d for i in SEED["incidents"] for d in i["decisions"]} <= ids
    for c in conflicts:  # keeping a conflict on purpose replaces the decision it broke
        status = run(get_decision(db, c["id"])).status.value
        assert (status == "superseded") == (c["outcome"] == "kept"), c


def test_follow_up_never_looks_for_sample_pull_requests(sample):
    class NoGitHub:
        async def pull(self, repo, number):
            raise AssertionError(f"asked GitHub for {repo}#{number}")

    later = datetime.now(timezone.utc) + timedelta(days=30)
    assert run(follow_up(sample[0], NoGitHub(), now=later)).nudged == []


def test_a_plain_list_of_decisions_can_still_be_seeded():
    db = FakeDB()
    run(reset_memory.load(db, FakeDriver(), FakeEmbedder(), {"decisions": SEED["decisions"][:1]}))
    assert list(db.decisions.docs) == ["KEEP-D-001"]
