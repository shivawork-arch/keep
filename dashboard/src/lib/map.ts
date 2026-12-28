// Draws the decision map with Cytoscape. Kept apart from the React component so tests can run it without a browser.
import type cytoscape from "cytoscape";
import type { GraphEdge, GraphNode } from "@/lib/api";
import { layoutMap, type Box } from "./map-layout.ts";

const CHALK = "#eaf2fb", LINE = "#6f9ccb", RED = "#ff6b84", AMBER = "#f2c14e", RULE = "#b9a6ff";
const PAPER = "#0f2f57", DECISION = "#cfe3fa", GLOW = "#7db4f0";
const SANS = "Archivo, system-ui, sans-serif", MONO = "IBM Plex Mono, monospace";
const SMALL_SCREEN_ZOOM = 0.85;

const LABEL = { // text size, average letter width, and where a caption wraps
  decision: { size: 13.5, letter: 7.1, wrap: 136 },
  file: { size: 12, letter: 7.2, wrap: 400 },
  person: { size: 13, letter: 6.9, wrap: 400 },
  incident: { size: 13.5, letter: 7.1, wrap: 136 },
  pattern: { size: 12.5, letter: 6.5, wrap: 330 },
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
  return { file: 11, person: 32, incident: 38, pattern: 20 }[n.kind];
}

function boxOf(n: GraphNode, text: string, size: number): Box {
  const rows = text.split("\n"), { size: font, letter } = LABEL[n.kind];
  return { halfWidth: Math.max(size, Math.max(...rows.map((r) => r.length)) * letter) / 2,
    up: size / 2, down: size / 2 + LABEL_GAP + rows.length * font * LINE_HEIGHT };
}

const glow = (color: string, opacity: number) => ({ "underlay-color": color, "underlay-opacity": opacity, "underlay-padding": 7, "underlay-shape": "ellipse" });
const STYLE = [
  { selector: "node", style: { width: "data(size)", height: "data(size)", label: "data(caption)", color: CHALK, "font-family": SANS,
      "text-valign": "bottom", "text-margin-y": LABEL_GAP, "text-wrap": "wrap", "text-max-width": "600px", "line-height": LINE_HEIGHT,
      "text-outline-color": PAPER, "text-outline-width": 3, "border-width": 0 } },
  { selector: "node[kind='decision']", style: { "background-color": DECISION, "font-size": LABEL.decision.size, "font-weight": 600, ...glow(GLOW, 0.22) } },
  { selector: "node[kind='decision'][status!='active']", style: { "background-color": PAPER, "border-width": 3, "border-color": RED,
      "border-style": "dashed", color: "#c9d8ea", "underlay-opacity": 0 } },
  { selector: "node[decay='likely_outdated']", style: { "border-width": 4, "border-color": AMBER } },
  { selector: "node[?security]", style: { "border-width": 4, "border-color": RED } },
  { selector: "node[kind='file']", style: { shape: "rectangle", "background-color": LINE, "font-family": MONO, "font-size": LABEL.file.size, color: "#b4cfec" } },
  { selector: "node[kind='person']", style: { "background-color": AMBER, color: AMBER, "font-size": LABEL.person.size } },
  { selector: "node[kind='incident']", style: { shape: "diamond", "background-color": RED, color: RED, "font-size": LABEL.incident.size,
      "font-weight": 600, ...glow(RED, 0.25) } },
  { selector: "node[kind='pattern']", style: { shape: "hexagon", "background-color": RULE, color: RULE, "font-size": LABEL.pattern.size } },
  { selector: "edge", style: { width: 1.5, "line-color": LINE, opacity: 0.75, "curve-style": "straight" } },
  { selector: "edge[kind='DECIDED']", style: { "line-color": AMBER, opacity: 0.4 } },
  { selector: "edge[kind='RELATES_TO']", style: { "line-color": RED, opacity: 0.95, width: 2.5 } },
  { selector: "edge[kind='DEPENDS_ON'],edge[kind='SUPERSEDES']", style: { "line-color": CHALK, opacity: 0.95, width: 2.5,
      "target-arrow-shape": "triangle", "target-arrow-color": CHALK } },
  { selector: "edge[kind='SUPERSEDES']", style: { "line-color": RED, "target-arrow-color": RED, "line-style": "dashed" } },
  { selector: ".faded", style: { opacity: 0.12 } },
  { selector: "node.cited", style: { "underlay-opacity": 0.6, "underlay-padding": 14 } },
  { selector: "edge.lit", style: { opacity: 1, width: 3 } },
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

/** On a map larger than its panel, bring the lit nodes into view. */
export function reveal(cy: cytoscape.Core, ids: string[]): void {
  const lit = cy.nodes().filter((n) => ids.includes(n.id()));
  if (lit.empty()) return;
  const { x1, x2, y1, y2 } = lit.renderedBoundingBox();
  if (x1 < 0 || y1 < 0 || x2 > cy.width() || y2 > cy.height()) cy.center(lit);
}

function arrange(cy: cytoscape.Core, nodes: GraphNode[], edges: GraphEdge[]): void {
  const boxes = new Map(nodes.map((n) => {
    const data = cy.getElementById(n.id).data();
    return [n.id, boxOf(n, data.caption, data.size)];
  }));
  const map = layoutMap(nodes, edges, boxes, cy.width(), cy.height());
  cy.batch(() => map.points.forEach((point, id) => cy.getElementById(id).position(point)));
  const zoom = Math.max(Math.min(cy.width() / map.width, cy.height() / map.height), SMALL_SCREEN_ZOOM);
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
  cy.on("resize", () => { clearTimeout(resizing); resizing = setTimeout(() => { if (!cy.destroyed()) arrange(cy, nodes, edges); }, 200); });
  lightUp(cy, lit);
  reveal(cy, lit);
  return cy;
}
