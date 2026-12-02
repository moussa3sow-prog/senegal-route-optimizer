import "leaflet/dist/leaflet.css";

import L from "leaflet";
import { useEffect, useMemo } from "react";
import { GeoJSON, MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet";

import basemap from "@/data/basemap.json";
import { EDGES, HUBS } from "@/data/network";
import { edgeLine, type LatLng } from "@/components/map/geometry";
import type { Graph } from "@/lib/dijkstra";
import type { Step } from "@/lib/trace";

import { fmtD, type Algo } from "./scenario";

export type AlgoMapProps = {
  graph: Graph;
  step: Step;
  stepKey: string;
  pulseMs: number;
  algo: Algo;
  origin: string;
  target: string;
  /** 0 = real map, 1 = abstract graph as drawn on the board. */
  graphT: number;
  /** Arc ids of the path to highlight (end of the run). */
  pathArcs: string[] | null;
  freight: { from: string; to: string } | null;
  cycle: string[] | null;
};

const hubLatLng = (id: string): LatLng => {
  const h = HUBS.find((x) => x.id === id)!;
  return [h.lat, h.lng];
};

/** Bends a road polyline towards the straight segment between its two cities (t = 0 road, t = 1 straight). */
function morph(points: LatLng[], a: LatLng, b: LatLng, t: number): LatLng[] {
  if (t <= 0 || points.length < 2) return points;
  const cum = [0];
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1]!;
    const q = points[i]!;
    cum.push(cum[i - 1]! + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  const total = cum[cum.length - 1] || 1;
  return points.map((p, i) => {
    const f = cum[i]! / total;
    const s: LatLng = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    return [p[0] + (s[0] - p[0]) * t, p[1] + (s[1] - p[1]) * t];
  });
}

/** Road of an edge, oriented a → b, already morphed. */
function useEdgeLines(t: number) {
  return useMemo(() => {
    const lines: Record<string, LatLng[]> = {};
    for (const e of EDGES) lines[e.id] = morph(edgeLine(e.id), hubLatLng(e.a), hubLatLng(e.b), t);
    return lines;
  }, [t]);
}

function oriented(lines: Record<string, LatLng[]>, edgeId: string, from: string): LatLng[] {
  const e = EDGES.find((x) => x.id === edgeId)!;
  const pts = lines[edgeId] ?? [];
  return e.a === from ? pts : [...pts].reverse();
}

/** The "travelling relaxation": the arc is drawn from its tail to its head over the step's duration. */
function Pulse({ line, kind, ms }: { line: LatLng[]; kind: string; ms: number }) {
  const map = useMap();
  useEffect(() => {
    if (line.length < 2) return;
    const layer = L.polyline(line, {
      className: `al-pulse al-pulse--${kind}`,
      interactive: false,
    }).addTo(map);
    const el = layer.getElement() as SVGPathElement | undefined;
    if (el) {
      el.setAttribute("pathLength", "1");
      el.style.setProperty("--pulse-ms", `${Math.max(250, ms * 0.7)}ms`);
    }
    return () => {
      layer.remove();
    };
  }, [map, line, kind, ms]);
  return null;
}

function FitNetwork() {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(L.latLngBounds(HUBS.map((h) => [h.lat, h.lng] as LatLng)), { padding: [60, 60] });
  }, [map]);
  return null;
}

const LOCK = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;

function nodeIcon(html: string) {
  return L.divIcon({ className: "", html, iconSize: [0, 0], iconAnchor: [0, 0] });
}

export default function AlgoMap(props: AlgoMapProps) {
  const { graph, step, stepKey, pulseMs, algo, origin, target, graphT, pathArcs, freight, cycle } =
    props;
  const lines = useEdgeLines(graphT);
  const settled = new Set(step.settled);

  // Arcs of the current shortest-path tree (the π pointers).
  const treeEdges = new Set(Object.values(step.prev).flatMap((a) => (a ? [a.edgeId] : [])));
  const pathEdges = new Set(
    (pathArcs ?? [])
      .map((id) => graph.arcs.find((a) => a.id === id)?.edgeId)
      .filter(Boolean) as string[],
  );
  const cycleEdges = new Set<string>();
  if (cycle) {
    cycle.forEach((u, i) => {
      const v = cycle[(i + 1) % cycle.length]!;
      const e = EDGES.find((x) => (x.a === u && x.b === v) || (x.a === v && x.b === u));
      if (e) cycleEdges.add(e.id);
    });
  }
  const freightEdge = freight
    ? EDGES.find(
        (e) =>
          (e.a === freight.from && e.b === freight.to) ||
          (e.a === freight.to && e.b === freight.from),
      )?.id
    : undefined;

  const arc = step.arc;
  const improving =
    step.after !== undefined && step.before !== undefined && step.after < step.before;
  const pulseKind =
    step.kind === "relax"
      ? "relax"
      : step.kind === "no-improve"
        ? "idle"
        : step.kind === "blocked-settled"
          ? improving
            ? "error"
            : "idle"
          : null;
  const pulseLine = useMemo(
    () => (arc && pulseKind ? oriented(lines, arc.edgeId, arc.from) : []),
    [arc, pulseKind, lines],
  );

  const weightOf = (from: string, to: string, edgeId: string) =>
    graph.arcs.find((a) => a.edgeId === edgeId && a.from === from && a.to === to)?.weight;

  return (
    <MapContainer
      center={[14.5, -15.8]}
      zoom={8}
      minZoom={6}
      zoomSnap={0.25}
      className="h-full w-full al-map"
      zoomControl={false}
      attributionControl={graphT < 0.5}
    >
      <FitNetwork />
      <GeoJSON
        data={basemap as GeoJSON.FeatureCollection}
        style={(f) => ({
          className: "al-land",
          fillColor:
            f?.properties?.code === "SN"
              ? "#f4f1e8"
              : f?.properties?.code === "GM"
                ? "#ece8dc"
                : "#e9e9e4",
          fillOpacity: 1 - graphT * 0.65,
          color: "#a8a59a",
          weight: f?.properties?.code === "SN" ? 1.4 : 0.8,
          opacity: 1 - graphT * 0.7,
        })}
      />
      {graphT < 0.98 && (
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          opacity={0.55 * (1 - graphT)}
        />
      )}

      {EDGES.map((e) => {
        const cls = [
          "al-edge",
          treeEdges.has(e.id) ? "al-edge--tree" : "",
          pathEdges.has(e.id) ? "al-edge--path" : "",
          e.id === freightEdge ? "al-edge--freight" : "",
          cycleEdges.has(e.id) ? "al-edge--cycle" : "",
        ].join(" ");
        return (
          <Polyline
            key={`${e.id}-${cls}`}
            positions={lines[e.id] ?? []}
            pathOptions={{ className: cls, interactive: false }}
          />
        );
      })}

      {pulseKind && pulseLine.length > 1 && (
        <Pulse key={stepKey} line={pulseLine} kind={pulseKind} ms={pulseMs} />
      )}

      {/* Weights on the edges, as on the board (graph view), and the freight arc at all times. */}
      {EDGES.map((e) => {
        const isFreight = e.id === freightEdge;
        if (graphT < 0.5 && !isFreight) return null;
        const pts = lines[e.id] ?? [];
        // The freight label sits near the Fatick end, to the right of the road, clear of Mbour and Diourbel.
        const mid = pts[Math.floor(pts.length * (isFreight ? 0.3 : 0.5))];
        if (!mid) return null;
        const ab = weightOf(e.a, e.b, e.id);
        const ba = weightOf(e.b, e.a, e.id);
        let html: string;
        if (ab === undefined && ba === undefined) return null;
        if (ab === ba) html = `<span class="al-w">${fmtD(ab)}</span>`;
        else {
          const neg = (w?: number) => (w !== undefined && w < 0 ? " al-w--neg" : "");
          const [x, y, wxy, wyx] =
            freight && e.a === freight.from ? [e.a, e.b, ab, ba] : [e.b, e.a, ba, ab];
          html = `<span class="al-w al-w--pair"><span class="${neg(wxy)}">${cityShort(x)}→${cityShort(y)} ${fmtD(wxy)}</span><span class="${neg(wyx)}">${cityShort(y)}→${cityShort(x)} ${fmtD(wyx)}</span></span>`;
        }
        return (
          <Marker
            key={`w-${e.id}`}
            position={mid}
            icon={nodeIcon(
              `<div class="al-wrap${isFreight ? " al-wrap--freight" : ""}">${html}</div>`,
            )}
            interactive={false}
            zIndexOffset={200}
          />
        );
      })}

      {HUBS.map((h) => {
        const d = step.dist[h.id];
        const finite = d !== undefined && Number.isFinite(d);
        const isSettled = settled.has(h.id);
        const isCurrent =
          step.node === h.id &&
          ["extract", "relax", "blocked-settled", "stale", "init"].includes(step.kind);
        const state =
          algo === "dijkstra"
            ? isSettled
              ? "settled"
              : finite
                ? "frontier"
                : "unseen"
            : finite
              ? "reached"
              : "unseen";
        const inCycle = cycle?.includes(h.id);
        const ghost =
          step.kind === "blocked-settled" && improving && step.node === h.id
            ? `<span class="al-ghost">${fmtD(step.after)} ?</span>`
            : "";
        const struck =
          step.kind === "relax" && step.node === h.id
            ? `<s class="al-old">${fmtD(step.before)}</s>`
            : "";
        const role =
          h.id === origin ? " al-node--source" : h.id === target ? " al-node--target" : "";
        const html = `<div class="al-node al-node--side-${LABEL_SIDE[h.id] ?? "right"} al-node--${state}${isCurrent ? " al-node--current" : ""}${inCycle ? " al-node--cycle" : ""}${role}">
          <span class="al-dot">${isSettled ? LOCK : ""}</span>
          <span class="al-label"><span class="al-name">${h.city}</span><span class="al-d">${struck}${fmtD(d)}</span>${ghost}</span>
        </div>`;
        return (
          <Marker
            key={h.id}
            position={[h.lat, h.lng]}
            icon={nodeIcon(html)}
            interactive={false}
            zIndexOffset={isCurrent ? 1000 : 500}
          />
        );
      })}
    </MapContainer>
  );
}

/** Where each city's label sits around its dot, so the western cluster stays readable on a projector. */
const LABEL_SIDE: Record<string, "left" | "right" | "top" | "bottom"> = {
  dkr: "left",
  dia: "top",
  thi: "right",
  mbo: "left",
  fat: "bottom",
  dio: "right",
  kao: "right",
  tou: "right",
  lou: "right",
  stl: "right",
  tam: "left",
  zig: "right",
};

const SHORT: Record<string, string> = {
  dkr: "Dkr",
  dia: "Diam",
  thi: "Thiès",
  mbo: "Mbour",
  fat: "Fatick",
  dio: "Diourbel",
  kao: "Kaolack",
  tou: "Touba",
  lou: "Louga",
  stl: "St-Louis",
  tam: "Tamba",
  zig: "Zig",
};
const cityShort = (id: string) => SHORT[id] ?? id;
