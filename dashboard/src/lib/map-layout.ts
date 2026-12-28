// Where everything sits on the map. Starts from a rough spring layout, then tries many small moves and keeps
// those that leave fewer crossing lines and overlapping labels. The random numbers are seeded, so the same
// memory always gives the same map.
import type { GraphEdge, GraphNode } from "@/lib/api";

export interface Point { x: number; y: number }
/** A mark with its label, measured from the mark's centre. */
export interface Box { halfWidth: number; up: number; down: number }

const MIN_VIEW = { width: 900, height: 560 }; // smaller screens show part of the map and drag to the rest
const AREA_PER_MARK = 20_000; // px² each mark needs to stay readable
const MARGIN = 14, TOP = 40, RULES_HEIGHT = 58;
const LENGTH: Record<GraphEdge["kind"], number> = { GOVERNS: 95, DECIDED: 170, DEPENDS_ON: 165, SUPERSEDES: 140, RELATES_TO: 165 };
const COST = { crossing: 1, throughMark: 3, overlap: 6, length: 0.55, crowding: 0.25 };
const MAX_MOVES = 25_000, WORK = 10_000_000; // the second keeps a very large map from freezing the page

function seededRandom(seed: number) { // mulberry32
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const turn = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
export const cross = (a: Point, b: Point, c: Point, d: Point) =>
  turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;

function hitsBox(a: Point, b: Point, at: Point, box: Box): boolean {
  let enter = 0, leave = 1;
  for (const [from, delta, low, high] of [[a.x, b.x - a.x, at.x - box.halfWidth, at.x + box.halfWidth],
    [a.y, b.y - a.y, at.y - box.up, at.y + box.down]]) {
    if (delta === 0) { if (from < low || from > high) return false; continue; }
    const one = (low - from) / delta, two = (high - from) / delta;
    enter = Math.max(enter, Math.min(one, two)); leave = Math.min(leave, Math.max(one, two));
  }
  return enter < leave;
}

export function overlap(a: Point, boxA: Box, b: Point, boxB: Box, gap = 0): number {
  const wide = Math.min(a.x + boxA.halfWidth, b.x + boxB.halfWidth) - Math.max(a.x - boxA.halfWidth, b.x - boxB.halfWidth) + gap;
  const tall = Math.min(a.y + boxA.down, b.y + boxB.down) - Math.max(a.y - boxA.up, b.y - boxB.up) + gap;
  return wide > 0 && tall > 0 ? 0.3 + Math.min(wide, tall) / 30 : 0;
}

export function layoutMap(nodes: GraphNode[], edges: GraphEdge[], boxes: Map<string, Box>,
                          viewWidth: number, viewHeight: number): { points: Map<string, Point>; width: number; height: number } {
  const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
  const rules = nodes.filter((n) => n.kind === "pattern").sort(byId); // not linked to anything: a row of their own
  const marks = nodes.filter((n) => n.kind !== "pattern").sort(byId);
  const below = rules.length ? RULES_HEIGHT : 0;

  let width = Math.max(viewWidth, MIN_VIEW.width), height = Math.max(viewHeight, MIN_VIEW.height);
  const grow = Math.max(1, Math.sqrt((marks.length * AREA_PER_MARK) / (width * height)));
  width *= grow; height *= grow;

  const index = new Map(marks.map((n, i) => [n.id, i]));
  const box = marks.map((n) => boxes.get(n.id)!);
  const lines = edges.filter((e) => index.has(e.source) && index.has(e.target))
    .map((e) => ({ a: index.get(e.source)!, b: index.get(e.target)!, length: LENGTH[e.kind] }));
  const linesOf = marks.map((_, i) => lines.filter((l) => l.a === i || l.b === i));
  const keepIn = (p: Point, i: number): Point => ({
    x: Math.min(Math.max(p.x, MARGIN + box[i].halfWidth), width - MARGIN - box[i].halfWidth),
    y: Math.min(Math.max(p.y, TOP + box[i].up), height - below - MARGIN - box[i].down) });

  const random = seededRandom(7);
  const at = marks.map((_, i) => keepIn({ x: random() * width, y: random() * height }, i));

  // 1. Springs: linked marks pull together, all marks push apart.
  for (let heat = 60; heat > 1; heat *= 0.98) {
    const push = marks.map(() => ({ x: 0, y: 0 }));
    for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++) {
      const dx = at[i].x - at[j].x || 0.1, dy = at[i].y - at[j].y || 0.1, force = 16_000 / (dx * dx + dy * dy);
      push[i].x += dx * force; push[i].y += dy * force; push[j].x -= dx * force; push[j].y -= dy * force;
    }
    for (const { a, b, length } of lines) {
      const dx = at[b].x - at[a].x, dy = at[b].y - at[a].y, pull = Math.hypot(dx, dy) / length;
      push[a].x += dx * pull; push[a].y += dy * pull; push[b].x -= dx * pull; push[b].y -= dy * pull;
    }
    push.forEach((p, i) => {
      const step = Math.min(1, heat / (Math.hypot(p.x, p.y) || 1));
      at[i] = keepIn({ x: at[i].x + p.x * step, y: at[i].y + p.y * step }, i);
    });
  }

  // 2. Small moves, judged by what a reader would trip over.
  const cost = (i: number, p: Point): number => {
    let sum = 0;
    for (let j = 0; j < at.length; j++) {
      if (j === i) continue;
      sum += COST.overlap * overlap(p, box[i], at[j], box[j], 8);
      sum += COST.crowding * 10_000 / ((p.x - at[j].x) ** 2 + (p.y - at[j].y) ** 2 + 1);
    }
    for (const mine of linesOf[i]) {
      const other = mine.a === i ? mine.b : mine.a, end = at[other];
      sum += COST.length * (Math.hypot(p.x - end.x, p.y - end.y) / mine.length - 1) ** 2;
      for (const l of lines) if (l.a !== i && l.b !== i && l.a !== other && l.b !== other && cross(p, end, at[l.a], at[l.b])) sum += COST.crossing;
      for (let j = 0; j < at.length; j++) if (j !== i && j !== other && hitsBox(p, end, at[j], box[j])) sum += COST.throughMark;
    }
    for (const l of lines) if (l.a !== i && l.b !== i && hitsBox(at[l.a], at[l.b], p, box[i])) sum += COST.throughMark;
    return sum;
  };
  const moves = at.length ? Math.min(MAX_MOVES, Math.floor(WORK / ((lines.length + at.length) * (1 + (2 * lines.length) / at.length)))) : 0;
  for (let k = 0; k < moves; k++) {
    const left = 1 - k / moves, i = Math.floor(random() * at.length), reach = 25 + 420 * left * left;
    const next = keepIn({ x: at[i].x + (random() - 0.5) * reach * 2, y: at[i].y + (random() - 0.5) * reach * 1.4 }, i);
    const worse = cost(i, next) - cost(i, at[i]);
    if (worse <= 0 || random() < Math.exp(-worse / (0.9 * left * left + 0.001))) at[i] = next;
  }

  const points = new Map(marks.map((n, i) => [n.id, at[i]]));
  rules.forEach((n, i) => points.set(n.id, { x: ((i + 0.5) * width) / rules.length, y: height - below + 14 }));
  return { points, width, height };
}
