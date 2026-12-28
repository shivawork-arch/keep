// Draws the decision map with Cytoscape. Kept apart from the React component so tests can run it without a browser.
import type cytoscape from "cytoscape";
import type { GraphEdge, GraphNode } from "@/lib/api";
import { layoutMap, type Box } from "./map-layout.ts";

const STAR = "#fbf3df", TEXT = "#f1ead8", BRASS = "#e2b866", CORAL = "#ff8562";
const SEA = "#7fb0ae", SEA_TEXT = "#9cc4c1", THREAD = "#5b8d8c", NIGHT = "#081a1e";
/** Labels are painted on a canvas, so this font must be loaded before the map is drawn. */
export const MAP_FONT = '"Alegreya Sans"';
const SMALL_SCREEN_ZOOM = 0.85;
const PANEL_WIDTH = 382, PANEL_FROM = 861; // the details panel covers this much of the right side on wide screens

const LABEL = { // text size, average letter width, and where a caption wraps
  decision: { size: 14.5, letter: 7.1, wrap: 136 },
  file: { size: 13.5, letter: 6.6, wrap: 400 },
  person: { size: 14.5, letter: 7, wrap: 400 },
  incident: { size: 14.5, letter: 7.1, wrap: 136 },
  pattern: { size: 13.5, letter: 6.5, wrap: 330 },
} as const;
const LINE_HEIGHT = 1.15, LABEL_GAP = 5;

function wrap(text: string, max: number): string[] {
  return text.split(" ").reduce<string[]>((rows, word) => {
    const last = rows[rows.length - 1];
    if (last !== undefined && `${last} ${word}`.length <= max) rows[rows.length - 1] = `${last} ${word}`;
    else rows.push(word);
    return rows;
  }, []);
}

function caption(n: GraphNode): string {
  if (n.kind === "file") return n.label.split("/").slice(-2).join("/"); // the full path is in the details panel
  if (n.kind === "person") return n.label.replace(/^@/, "");
  const { wrap: width, letter } = LABEL[n.kind];
  const rows = wrap(n.label, Math.floor(width / letter));
  const note = n.kind !== "decision" ? "" : n.status !== "active" ? `(${n.status})` : n.decay === "likely_outdated" ? "(may be outdated)" : "";
  return [...rows.slice(0, 3), ...(rows.length > 3 ? ["…"] : []), ...(note ? [note] : [])].join("\n");
}

/** Decisions with more links are drawn bigger. */
function markSize(n: GraphNode, links: number): number {
  if (n.kind === "decision") return Math.min(24 + links * 4, 56);
  return { file: 7, person: 32, incident: 38, pattern: 20 }[n.kind];
}

function boxOf(n: GraphNode, text: string, size: number): Box {
  const rows = text.split("\n"), { size: font, letter } = LABEL[n.kind];
  return { halfWidth: Math.max(size, Math.max(...rows.map((r) => r.length)) * letter) / 2,
    up: size / 2, down: size / 2 + LABEL_GAP + rows.length * font * LINE_HEIGHT };
}

const glow = (color: string, opacity: number) => ({ "underlay-color": color, "underlay-opacity": opacity, "underlay-padding": 9, "underlay-shape": "ellipse" });
const STYLE = [
  { selector: "node", style: { width: "data(size)", height: "data(size)", label: "data(caption)", color: TEXT,
      "font-family": `${MAP_FONT}, system-ui, sans-serif`, "text-valign": "bottom", "text-margin-y": LABEL_GAP, "text-wrap": "wrap",
      "text-max-width": "600px", "line-height": LINE_HEIGHT, "text-outline-color": NIGHT, "text-outline-width": 3, "border-width": 0 } },
  { selector: "node[kind='decision']", style: { "background-color": STAR, "font-size": LABEL.decision.size, "font-weight": 500, ...glow(BRASS, 0.2) } },
  { selector: "node[?security]", style: { "border-width": 3, "border-color": CORAL } },
  { selector: "node[decay='likely_outdated']", style: { "border-width": 4, "border-color": BRASS } },
  { selector: "node[kind='decision'][status!='active']", style: { "background-color": NIGHT, "border-width": 2.5, "border-color": SEA,
      "border-style": "dashed", color: SEA_TEXT, "underlay-opacity": 0 } },
  { selector: "node[kind='file']", style: { "background-color": SEA, color: SEA_TEXT, "font-size": LABEL.file.size } },
  { selector: "node[kind='person']", style: { "background-color": NIGHT, "border-width": 2.5, "border-color": BRASS, color: BRASS, "font-size": LABEL.person.size } },
  { selector: "node[kind='incident']", style: { shape: "diamond", "background-color": CORAL, color: CORAL, "font-size": LABEL.incident.size,
      "font-weight": 700, ...glow(CORAL, 0.25) } },
  { selector: "node[kind='pattern']", style: { shape: "hexagon", "background-color": SEA, color: SEA_TEXT, "font-size": LABEL.pattern.size } },
  { selector: "edge", style: { width: 1, "line-color": THREAD, opacity: 0.8, "curve-style": "straight" } },
  { selector: "edge[kind='DECIDED']", style: { "line-color": BRASS, opacity: 0.36, "line-style": "dotted", width: 1.5 } },
  { selector: "edge[kind='RELATES_TO']", style: { "line-color": CORAL, opacity: 0.9, width: 2 } },
  { selector: "edge[kind='DEPENDS_ON'],edge[kind='SUPERSEDES']", style: { "line-color": STAR, opacity: 0.85, width: 1.75,
      "target-arrow-shape": "triangle", "target-arrow-color": STAR } },
  { selector: "edge[kind='SUPERSEDES']", style: { "line-style": "dashed" } },
  { selector: ".faded", style: { opacity: 0.13 } },
  { selector: "node.cited", style: { "underlay-opacity": 0.55, "underlay-padding": 16 } },
  { selector: "edge.lit", style: { opacity: 1, width: 2.5 } },
];

/** Light up these nodes and what they connect to, and dim the rest. An empty list clears it. */
export function lightUp(cy: cytoscape.Core, ids: string[]): void {
  cy.elements().removeClass("faded lit cited");
  const hit = cy.nodes().filter((n) => ids.includes(n.id()));
  if (hit.empty()) return;
  cy.elements().addClass("faded");
  hit.closedNeighborhood().removeClass("faded");
  hit.addClass("cited").connectedEdges().addClass("lit");
}

/** Slide the map so the lit marks are on screen and clear of the details panel. Clearing the marks slides it back. */
export function reveal(cy: cytoscape.Core, ids: string[]): void {
  const before = cy.scratch("slide") ?? { x: 0, y: 0 };
  cy.panBy({ x: -before.x, y: -before.y });
  const slide = { x: 0, y: 0 };
  const lit = cy.nodes().filter((n) => ids.includes(n.id()));
  if (lit.nonempty()) {
    const free = cy.width() - (cy.width() >= PANEL_FROM ? PANEL_WIDTH : 0);
    const around = lit.closedNeighborhood().renderedBoundingBox(), own = lit.renderedBoundingBox();
    if (around.w <= free && around.h <= cy.height()) {
      slide.x = around.x2 > free ? free - around.x2 : Math.max(-around.x1, 0);
      slide.y = around.y2 > cy.height() ? cy.height() - around.y2 : Math.max(-around.y1, 0);
    } else if (own.x1 < 0 || own.x2 > free || own.y1 < 0 || own.y2 > cy.height()) { // no room for its links: centre the mark
      slide.x = (free - own.x1 - own.x2) / 2;
      slide.y = (cy.height() - own.y1 - own.y2) / 2;
    }
    cy.panBy(slide);
  }
  cy.scratch("slide", slide);
}

function arrange(cy: cytoscape.Core, nodes: GraphNode[], edges: GraphEdge[]): void {
  const boxes = new Map(nodes.map((n) => {
    const data = cy.getElementById(n.id).data();
    return [n.id, boxOf(n, data.caption, data.size)];
  }));
  const map = layoutMap(nodes, edges, boxes, cy.width(), cy.height());
  cy.batch(() => map.points.forEach((point, id) => cy.getElementById(id).position(point)));
  const zoom = Math.max(Math.min(cy.width() / map.width, cy.height() / map.height), SMALL_SCREEN_ZOOM);
  cy.scratch("slide", { x: 0, y: 0 });
  cy.viewport({ zoom, pan: { x: (cy.width() - map.width * zoom) / 2, y: (cy.height() - map.height * zoom) / 2 } });
}

export function drawMap(create: typeof cytoscape, container: HTMLElement | undefined, nodes: GraphNode[], edges: GraphEdge[],
                        lit: string[]): cytoscape.Core {
  const linkCount = (id: string) => edges.filter((e) => e.source === id || e.target === id).length;
  const cy = create({
    container,
    headless: !container,
    elements: [
      ...nodes.map((n) => ({ data: { ...n, caption: caption(n), size: markSize(n, linkCount(n.id)) } })),
      ...edges.map((e, i) => ({ data: { ...e, id: `e${i}` } })),
    ],
    style: STYLE as unknown as cytoscape.StylesheetStyle[],
    layout: { name: "preset", fit: false },
    minZoom: 0.3,
    maxZoom: 2.2,
    autoungrabify: true,
  });
  arrange(cy, nodes, edges);
  let resizing: ReturnType<typeof setTimeout>;
  cy.on("resize", () => { clearTimeout(resizing); resizing = setTimeout(() => {
    if (cy.destroyed()) return;
    arrange(cy, nodes, edges);
    reveal(cy, cy.nodes(".cited").map((n) => n.id()));
  }, 200); });
  lightUp(cy, lit);
  reveal(cy, lit);
  return cy;
}
