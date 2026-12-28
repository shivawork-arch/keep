import assert from "node:assert/strict";
import { test } from "node:test";
import { ago, brokenCounts, countOutcomes, experts, folderOf, folders, linkedTo, neighbours } from "./insights.ts";

const decision = (id, files, more = {}) => ({ id, kind: "decision", label: id, status: "active", files, decided_by: ["ana"], ...more });
const review = (number, ...conflicts) => ({ number, conflicts: conflicts.map(([id, outcome, file = "a.py"]) => ({ id, outcome, file })) });

test("a decision on two files of one folder counts once for the folder", () => {
  const rows = folders([decision("D1", ["src/api/a.py", "src/api/b.py"]), decision("D2", ["src/api/a.py"]), decision("D3", ["README.md"])]);
  assert.deepEqual(rows.map((f) => [f.path, f.decisions]), [["src/api/", 2], ["./", 1]]);
  assert.deepEqual(rows[0].files, [{ path: "src/api/a.py", decisions: 2 }, { path: "src/api/b.py", decisions: 1 }]);
  assert.equal(folderOf("src/x/y.py"), "src/x/");
});

test("a decision broken in two files of one pull request counts as one pull request", () => {
  const reviews = [review(1, ["D2", "fixed"], ["D2", "open", "b.py"]), review(2, ["D1", "open"], ["D2", "kept"]), review(3)];
  assert.deepEqual([...brokenCounts(reviews)], [["D2", 2], ["D1", 1]]);
  assert.deepEqual(countOutcomes(reviews), { open: 2, fixed: 1, kept: 1, answered: 0 });
});

test("people are credited only for decisions that still count", () => {
  const rows = experts([decision("D1", ["src/a/x.py"], { status: "superseded", decided_by: ["omar"] }), decision("D2", ["src/b/x.py"])]);
  assert.deepEqual(rows, [{ name: "ana", decisions: 1, folders: ["src/b/"] }]);
});

test("links read the right way round, replacements first, and neighbours leave them out", () => {
  const nodes = [decision("D1", ["src/a/x.py"]), decision("D2", ["src/a/y.py"]), decision("D3", ["src/a/z.py"], { status: "superseded" }), decision("D4", ["src/a/y.py"])];
  const edges = [{ source: "D1", target: "D2", kind: "DEPENDS_ON" }, { source: "D1", target: "D3", kind: "SUPERSEDES" }];
  const links = linkedTo("D1", nodes, edges);
  assert.deepEqual(links.map((l) => [l.why, l.node.id]), [["Replaces", "D3"], ["Depends on", "D2"]]);
  assert.equal(linkedTo("D2", nodes, edges)[0].why, "Needed by");
  assert.deepEqual(neighbours(nodes[0], nodes, links).map((n) => n.id), ["D4"]);
});

test("times read as a person would say them", () => {
  const now = Date.parse("2026-12-28T12:00:00Z");
  assert.deepEqual(["2026-12-28T11:58:00+00:00", "2026-12-28T09:10:00+00:00", "2026-12-26T09:00:00+00:00", "2026-12-28T12:05:00+00:00"]
    .map((t) => ago(t, now)), ["2m ago", "2h ago", "2d ago", "0m ago"]);
});
