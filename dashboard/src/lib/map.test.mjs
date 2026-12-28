import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import cytoscape from "cytoscape";
import { drawMap, lightUp } from "./map.ts";
import { cross, layoutMap, overlap } from "./map-layout.ts";

// The sample decisions the demo uses, in the shape /graph returns.
const seed = JSON.parse(readFileSync(new URL("../../../scripts/seed.json", import.meta.url), "utf8"));
const decisions = seed.decisions.map((d, i) => ({ ...d, id: `KEEP-D-${String(i + 1).padStart(3, "0")}`, kind: "decision", label: d.title, status: "active" }));
const unique = (key) => [...new Set(decisions.flatMap((d) => d[key]))];
const nodes = [...decisions, ...unique("files").map((f) => ({ id: f, kind: "file", label: f })),
  ...unique("decided_by").map((p) => ({ id: `@${p}`, kind: "person", label: p }))];
const edges = [...decisions.flatMap((d) => [...d.files.map((f) => ({ source: d.id, target: f, kind: "GOVERNS" })),
  ...d.decided_by.map((p) => ({ source: `@${p}`, target: d.id, kind: "DECIDED" }))]),
  ...seed.links.map(([source, target]) => ({ source, target, kind: "DEPENDS_ON" }))];

const classesOf = (cy, id) => cy.getElementById(id).classes();

test("a map redrawn after an answer still lights up the cited decision", () => {
  const cy = drawMap(cytoscape, undefined, nodes, edges, ["KEEP-D-006"]);
  assert.ok(classesOf(cy, "KEEP-D-006").includes("cited"));
  assert.ok(classesOf(cy, "KEEP-D-009").includes("faded"));
  assert.ok(!classesOf(cy, "src/payments/charge.py").includes("faded"));
  lightUp(cy, []);
  assert.equal(cy.elements(".faded, .cited, .lit").length, 0);
});

const BOX = { halfWidth: 60, up: 16, down: 40 };
const boxesFor = (list) => new Map(list.map((n) => [n.id, BOX]));

function overlaps(points) {
  const at = [...points.values()];
  return at.flatMap((a, i) => at.slice(i + 1).filter((b) => overlap(a, BOX, b, BOX) > 0)).length;
}

test("labels do not overlap on the demo map or on one four times its size", () => {
  assert.equal(overlaps(layoutMap(nodes, edges, boxesFor(nodes), 1000, 570).points), 0);
  const many = Array.from({ length: 100 }, (_, i) => ({ id: `D${i}`, kind: "decision", label: "x" }));
  const chain = many.slice(1).map((n, i) => ({ source: `D${i}`, target: n.id, kind: "DEPENDS_ON" }));
  assert.equal(overlaps(layoutMap(many, chain, boxesFor(many), 1000, 570).points), 0);
});

test("few lines cross on the demo map", () => {
  const crossings = (points) => {
    const lines = edges.map((e) => [points.get(e.source), points.get(e.target)]);
    return lines.flatMap((a, i) => lines.slice(i + 1).filter((b) => cross(...a, ...b))).length;
  };
  const ring = new Map(nodes.map((n, i) => [n.id, { x: Math.cos((i * 2 * Math.PI) / nodes.length), y: Math.sin((i * 2 * Math.PI) / nodes.length) }]));
  const drawn = crossings(layoutMap(nodes, edges, boxesFor(nodes), 1500, 620).points);
  assert.ok(drawn < crossings(ring) / 5, `${drawn} crossings, ${crossings(ring)} in a plain ring`);
});

test("the same memory always gives the same map, whatever order it arrives in", () => {
  const first = layoutMap(nodes, edges, boxesFor(nodes), 1000, 570).points;
  const again = layoutMap([...nodes].reverse(), edges, boxesFor(nodes), 1000, 570).points;
  nodes.forEach((n) => assert.deepEqual(again.get(n.id), first.get(n.id)));
});

test("an empty memory draws an empty map", () => {
  assert.equal(drawMap(cytoscape, undefined, [], [], []).elements().length, 0);
});
