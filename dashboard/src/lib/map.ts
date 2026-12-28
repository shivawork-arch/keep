// Draws the decision map with Cytoscape. Kept apart from the React component so tests can run it without a browser.
import type cytoscape from "cytoscape";
import type { GraphEdge, GraphNode } from "@/lib/api";
import { layoutMap, type Box } from "./map-layout.ts";

const TEXT = "#dfe5ec", SOFT = "#94a1b3", PANEL = "#1a1e25";
const GREEN = "#4cc38a", GREEN_FILL = "#14322a", RED = "#ff7b86", RED_FILL = "#3a1d24";
const AMBER = "#e9b44c", AMBER_FILL = "#38301b", BLUE = "#7cb7ff";
/** Labels are painted on a canvas, so these fonts must be loaded before the map is drawn. */
export const MAP_FONT = '"IBM Plex Sans"', MAP_CODE_FONT = '"JetBrains Mono"';
const READABLE = 0.6, SMALL_SCREEN_ZOOM = 0.85; // a map that must shrink below the first is shown in part, at the second

const LABEL = { // text size, average letter width, and where a caption wraps
  decision: { size: 13.5, letter: 7.2, wrap: 136 },
  file: { size: 11.5, letter: 6.9, wrap: 400 },
  person: { size: 13, letter: 6.9, wrap: 400 },
  incident: { size: 13.5, letter: 7.2, wrap: 136 },
} as const;
type Kind = keyof typeof LABEL;
/** Coding rules link to nothing, so they are listed on the Onboarding page instead of drawn. */
type MapNode = GraphNode & { kind: Kind };
export const isOnMap = (n: GraphNode): n is MapNode => n.kind in LABEL;
const LINE_HEIGHT = 1.15, LABEL_GAP = 5;

function wrap(text: string, max: number): string[] {
  return text.split(" ").reduce<string[]>((rows, word) => {
    const last = rows[rows.length - 1];
    if (last !== undefined && `${last} ${word}`.length <= max) rows[rows.length - 1] = `${last} ${word}`;
    else rows.push(word);
    return rows;
  }, []);
}

function caption(n: MapNode): string {
  if (n.kind === "file") return n.label.split("/").slice(-2).join("/"); // the full path is in the details panel
  if (n.kind === "person") return n.label.replace(/^@/, "");
  const { wrap: width, letter } = LABEL[n.kind];
  const rows = wrap(n.label, Math.floor(width / letter));
  const note = n.kind !== "decision" ? "" : n.status !== "active" ? `(${n.status})` : n.decay === "likely_outdated" ? "(may be outdated)" : "";
  return [...rows.slice(0, 3), ...(rows.length > 3 ? ["…"] : []), ...(note ? [note] : [])].join("\n");
}

/** Decisions with more links are drawn bigger. */
function markSize(n: MapNode, links: number): number {
  if (n.kind === "decision") return Math.min(24 + links * 4, 56);
  return { file: 7, person: 22, incident: 36 }[n.kind];
}

function boxOf(n: MapNode, text: string, size: number): Box {
  const rows = text.split("\n"), { size: font, letter } = LABEL[n.kind];
  return { halfWidth: Math.max(size, Math.max(...rows.map((r) => r.length)) * letter) / 2,
    up: size / 2, down: size / 2 + LABEL_GAP + rows.length * font * LINE_HEIGHT };
}

const STYLE = [
  { selector: "node", style: { width: "data(size)", height: "data(size)", label: "data(caption)", color: TEXT,
      "font-family": `${MAP_FONT}, system-ui, sans-serif`, "text-valign": "bottom", "text-margin-y": LABEL_GAP, "text-wrap": "wrap",
      "text-max-width": "600px", "line-height": LINE_HEIGHT, "text-outline-color": PANEL, "text-outline-width": 3, "border-width": 0 } },
  { selector: "node[kind='decision']", style: { shape: "round-rectangle", "background-color": GREEN_FILL, "border-width": 2, "border-color": GREEN,
      "font-size": LABEL.decision.size, "font-weight": 600 } },
  { selector: "node[?security]", style: { "background-color": AMBER_FILL, "border-color": AMBER } },
  { selector: "node[decay='likely_outdated']", style: { "border-style": "dashed", "border-color": AMBER } },
  { selector: "node[kind='decision'][status!='active']", style: { "background-color": RED_FILL, "border-color": RED, "border-style": "dashed", color: SOFT } },
  { selector: "node[kind='file']", style: { "background-color": SOFT, color: SOFT, "font-size": LABEL.file.size,
      "font-family": `${MAP_CODE_FONT}, ui-monospace, monospace` } },
  { selector: "node[kind='person']", style: { "background-color": BLUE, color: BLUE, "font-size": LABEL.person.size } },
  { selector: "node[kind='incident']", style: { shape: "diamond", "background-color": RED, color: RED, "font-size": LABEL.incident.size, "font-weight": 600 } },
  { selector: "edge", style: { width: 1, "line-color": SOFT, opacity: 0.6, "curve-style": "straight" } },
  { selector: "edge[kind='DECIDED']", style: { "line-color": BLUE, opacity: 0.36, "line-style": "dotted", width: 1.5 } },
  { selector: "edge[kind='RELATES_TO']", style: { "line-color": RED, opacity: 0.8, width: 2 } },
  { selector: "edge[kind='DEPENDS_ON']", style: { "line-color": TEXT, opacity: 0.75, width: 1.75, "target-arrow-shape": "triangle", "target-arrow-color": TEXT } },
  { selector: "edge[kind='SUPERSEDES']", style: { "line-color": RED, opacity: 0.8, width: 1.75, "line-style": "dashed",
      "target-arrow-shape": "triangle", "target-arrow-color": RED } },
  { selector: ".faded", style: { opacity: 0.13 } },
  { selector: "node.cited", style: { "underlay-color": TEXT, "underlay-opacity": 0.2, "underlay-padding": 10, "underlay-shape": "round-rectangle" } },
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

/** Slide the map so the lit marks are on screen. Clearing the marks slides it back. */
export function reveal(cy: cytoscape.Core, ids: string[]): void {
  const before = cy.scratch("slide") ?? { x: 0, y: 0 };
  cy.panBy({ x: -before.x, y: -before.y });
  const slide = { x: 0, y: 0 };
  const lit = cy.nodes().filter((n) => ids.includes(n.id()));
  if (lit.nonempty()) {
    const around = lit.closedNeighborhood().renderedBoundingBox(), own = lit.renderedBoundingBox();
    if (around.w <= cy.width() && around.h <= cy.height()) {
      slide.x = around.x2 > cy.width() ? cy.width() - around.x2 : Math.max(-around.x1, 0);
      slide.y = around.y2 > cy.height() ? cy.height() - around.y2 : Math.max(-around.y1, 0);
    } else if (own.x1 < 0 || own.x2 > cy.width() || own.y1 < 0 || own.y2 > cy.height()) { // no room for its links: centre the mark
      slide.x = (cy.width() - own.x1 - own.x2) / 2;
      slide.y = (cy.height() - own.y1 - own.y2) / 2;
    }
    cy.panBy(slide);
  }
  cy.scratch("slide", slide);
}

function arrange(cy: cytoscape.Core, nodes: MapNode[], edges: GraphEdge[]): void {
  const boxes = new Map(nodes.map((n) => {
    const data = cy.getElementById(n.id).data();
    return [n.id, boxOf(n, data.caption, data.size)];
  }));
  const map = layoutMap(nodes, edges, boxes, cy.width(), cy.height());
  cy.batch(() => map.points.forEach((point, id) => cy.getElementById(id).position(point)));
  const whole = Math.min(cy.width() / map.width, cy.height() / map.height);
  const zoom = whole < READABLE ? SMALL_SCREEN_ZOOM : whole;
  cy.scratch("slide", { x: 0, y: 0 });
  cy.viewport({ zoom, pan: { x: (cy.width() - map.width * zoom) / 2, y: (cy.height() - map.height * zoom) / 2 } });
}

export function drawMap(create: typeof cytoscape, container: HTMLElement | undefined, all: GraphNode[], edges: GraphEdge[],
                        lit: string[]): cytoscape.Core {
  const nodes = all.filter(isOnMap);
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
