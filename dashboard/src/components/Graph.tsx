"use client";

import { useEffect, useRef } from "react";
import type { Core } from "cytoscape";
import type { GraphEdge, GraphNode } from "@/lib/api";
import { drawMap, lightUp, MAP_CODE_FONT, MAP_FONT, reveal } from "@/lib/map";

/** The decision map. `lit` holds the ids to light up: the clicked node, or the decisions an answer cited. */
export default function Graph({ nodes, edges, onSelect, lit }: {
  nodes: GraphNode[]; edges: GraphEdge[]; onSelect: (n: GraphNode | null) => void; lit: string[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  // The map is redrawn whenever memory reloads, so a new map must start with the current ids lit.
  const litRef = useRef<string[]>(lit);

  useEffect(() => {
    litRef.current = lit;
    if (!cyRef.current) return;
    lightUp(cyRef.current, lit);
    reveal(cyRef.current, lit);
  }, [lit]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cytoscape = (await import("cytoscape")).default; // browser-only library
      // allSettled: without the fonts the map is still drawn, in the fallback ones
      await Promise.allSettled(
        [`400 14px ${MAP_FONT}`, `600 14px ${MAP_FONT}`, `400 14px ${MAP_CODE_FONT}`].map((font) => document.fonts.load(font)),
      );
      if (cancelled || !box.current) return;
      const cy = drawMap(cytoscape, box.current, nodes, edges, litRef.current);
      cyRef.current = cy;
      cy.on("tap", (evt) => onSelect(evt.target === cy ? null : nodes.find((n) => n.id === evt.target.id()) ?? null));
    })();
    return () => {
      cancelled = true;
      cyRef.current?.destroy();
      cyRef.current = null;
    };
  }, [nodes, edges, onSelect]);

  return <div ref={box} className="graph" />;
}
