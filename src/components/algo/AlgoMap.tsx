import "leaflet/dist/leaflet.css";

import L from "leaflet";
import { useCallback, useEffect, useMemo } from "react";
import { GeoJSON, MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet";

import basemap from "@/data/basemap.json";
import { EDGES, HUBS } from "@/data/network";
import { sliceLine, useRoadLines, type LatLng } from "@/components/map/geometry";
import type { Graph } from "@/lib/dijkstra";
import type { Step } from "@/lib/trace";

import { fmtMin, type TruckState } from "./journey";
import { fmtD, type Algo } from "./scenario";

export type JourneyOverlay = {
  plan: { nodes: string[]; edgeIds: string[] } | null;
  oldPlan: { nodes: string[]; edgeIds: string[] } | null;
  trucks: TruckState[];
  incident: { edgeId: string; label: string } | null;
};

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
  /** Layout the camera frames: 0 = real map, 1 = board graph (graphT animates towards it). */
  view?: 0 | 1;
  /** Arc ids of the path read so far (π followed back from the target), highlighted on top. */
  pathArcs: string[] | null;
  /** Badge shown at the target once the whole path is read. */
  routeLabel?: string | null;
  /** The path read is not the cheapest one (Dijkstra with a negative arc): warning colours. */
  routeWarn?: boolean;
  freight: { from: string; to: string } | null;
  cycle: string[] | null;
  unit?: "fcfa" | "min";
  showValues?: boolean;
  journey?: JourneyOverlay | null;
};

const hubLatLng = (id: string): LatLng => {
  const h = HUBS.find((x) => x.id === id)!;
  return [h.lat, h.lng];
};

/**
 * Graph view layout, as one would draw the network on the board: same general geography, but the
 * crowded west (Dakar, Rufisque, Diamniadio, Thiès, Mbour) is spread out so every weight is readable.
 */
const BOARD: Record<string, LatLng> = {
  stl: [16.35, -16.35],
  lou: [15.75, -16.0],
  dkr: [14.7, -17.55],
  rfq: [14.2, -17.25],
  dia: [14.85, -16.95],
  thi: [15.1, -16.2],
  mbo: [14.0, -16.75],
  fat: [13.8, -15.85],
  dio: [14.75, -15.4],
  tou: [15.3, -14.7],
  kao: [13.55, -14.95],
  tam: [13.55, -13.3],
  zig: [12.95, -15.3],
};

/** Position of a hub at morph time t: real place at 0, board layout at 1. */
const hubAt = (id: string, t: number): LatLng => {
  const a = hubLatLng(id);
  const b = BOARD[id] ?? a;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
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

/**
 * Frames the network in the part of the map that is really visible: the legend covers the top and
 * the narration + player cover the bottom, so the padding is uneven. Refits when the view changes
 * (map / board graph) and whenever the container is resized (full screen, window, projector).
 */
function FitNetwork({ view, focus }: { view: 0 | 1; focus: LatLng[] | null }) {
  const map = useMap();
  const focusKey = focus ? focus.map((p) => p.join()).join(";") : "";
  useEffect(() => {
    // Whole network during the run; once the path is read, the camera closes in on it.
    const pts =
      focus && focus.length > 1
        ? focus
        : view === 1
          ? Object.values(BOARD)
          : HUBS.map((h) => [h.lat, h.lng] as LatLng);
    const fit = (animate: boolean) => {
      const h = map.getSize().y;
      map.flyToBounds(L.latLngBounds(pts), {
        paddingTopLeft: [focus ? 170 : 30, Math.min(focus ? 120 : 90, h * 0.13)],
        paddingBottomRight: [focus ? 170 : 30, Math.min(focus ? 200 : 170, h * 0.24)],
        animate,
        duration: focus ? 1.4 : 1.1,
      });
    };
    fit(true);
    const el = map.getContainer();
    let frame = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        map.invalidateSize({ animate: false });
        fit(false);
      });
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, view, focusKey]);
  return null;
}

const LOCK = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
const TRUCK_SVG = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>`;
const ALERT_SVG = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>`;

const divIcon = (html: string) =>
  L.divIcon({ className: "", html, iconSize: [0, 0], iconAnchor: [0, 0] });

/** Where each city's label sits around its dot, so the western cluster stays readable on a projector. */
const LABEL_SIDE: Record<string, "left" | "right" | "top" | "bottom"> = {
  dkr: "left",
  rfq: "bottom",
  dia: "top",
  thi: "right",
  mbo: "bottom",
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
  rfq: "Rufisque",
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

function Layers(props: AlgoMapProps) {
  const {
    graph,
    step,
    stepKey,
    pulseMs,
    algo,
    origin,
    target,
    graphT,
    pathArcs,
    freight,
    cycle,
    journey,
    routeLabel,
    routeWarn,
  } = props;
  const fmt = props.unit === "min" ? fmtMin : fmtD;
  const showValues = props.showValues ?? true;

  const bend = useCallback(
    (edgeId: string, pts: LatLng[]) => {
      const e = EDGES.find((x) => x.id === edgeId)!;
      return morph(pts, BOARD[e.a] ?? hubLatLng(e.a), BOARD[e.b] ?? hubLatLng(e.b), graphT);
    },
    [graphT],
  );
  // Parallel roads drawn apart, more so in the graph view where they would be two identical straight lines.
  const { line, path } = useRoadLines(bend, 1 + graphT * 1.4);
  const settled = new Set(step.settled);

  // Arcs of the current shortest-path tree (the π pointers).
  const treeEdges = new Set(Object.values(step.prev).flatMap((a) => (a ? [a.edgeId] : [])));
  const routeArcs = (pathArcs ?? [])
    .map((id) => graph.arcs.find((a) => a.id === id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));
  const routeNodes = routeArcs.length ? [routeArcs[0]!.from, ...routeArcs.map((a) => a.to)] : [];
  const routeEdgeIds = routeArcs.map((a) => a.edgeId);
  const routeLine = useMemo(
    () => (routeNodes.length > 1 ? path(routeNodes, routeEdgeIds) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [routeNodes.join(), routeEdgeIds.join(), path],
  );
  const reading = routeArcs.length > 0;
  const cycleEdges = new Set<string>();
  if (cycle) {
    cycle.forEach((u, i) => {
      const v = cycle[(i + 1) % cycle.length]!;
      const arc =
        graph.arcs.find((a) => a.from === u && a.to === v && a.weight < 0) ??
        graph.arcs.find((a) => a.from === u && a.to === v);
      if (arc) cycleEdges.add(arc.edgeId);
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
    () => (arc && pulseKind ? path([arc.from, arc.to], [arc.edgeId]) : []),
    [arc, pulseKind, path],
  );

  const weightOf = (from: string, to: string, edgeId: string) =>
    graph.arcs.find((a) => a.edgeId === edgeId && a.from === from && a.to === to)?.weight;
  const hideTree = Boolean(journey && !showValues);

  return (
    <>
      {EDGES.map((e) => {
        const cls = [
          "al-edge",
          !hideTree && treeEdges.has(e.id) ? "al-edge--tree" : "",
          reading ? "al-edge--muted" : "",
          e.id === freightEdge ? "al-edge--freight" : "",
          cycleEdges.has(e.id) ? "al-edge--cycle" : "",
          e.toll > 0 ? "al-edge--toll" : "",
        ].join(" ");
        return (
          <Polyline
            key={`${e.id}-${cls}`}
            positions={line(e.id)}
            pathOptions={{ className: cls, interactive: false }}
          />
        );
      })}

      <FitNetwork view={props.view ?? 0} focus={routeLabel && graphT === 0 ? routeLine : null} />

      {/* The path being read: a white casing, then the line, drawn above the π tree. */}
      {routeLine.length > 1 && (
        <>
          <Polyline
            key={`rc-${pathArcs!.join()}`}
            positions={routeLine}
            pathOptions={{ className: "al-route al-route--casing", interactive: false }}
          />
          <Polyline
            key={`r-${pathArcs!.join()}`}
            positions={routeLine}
            pathOptions={{
              className: `al-route${routeWarn ? " al-route--warn" : ""}`,
              interactive: false,
            }}
          />
        </>
      )}

      {journey?.oldPlan && (
        <Polyline
          key={`old-${journey.oldPlan.edgeIds.join()}`}
          positions={path(journey.oldPlan.nodes, journey.oldPlan.edgeIds)}
          pathOptions={{ className: "al-plan al-plan--old", interactive: false }}
        />
      )}
      {journey?.plan && (
        <Polyline
          key={`plan-${journey.plan.edgeIds.join()}`}
          positions={path(journey.plan.nodes, journey.plan.edgeIds)}
          pathOptions={{ className: "al-plan", interactive: false }}
        />
      )}
      {journey?.trucks
        .filter((t) => !t.ghost)
        .map((t) => {
          const done = [
            ...path(t.nodes.slice(0, t.leg + 1), t.edgeIds.slice(0, t.leg)),
            ...sliceLine(path([t.nodes[t.leg]!, t.nodes[t.leg + 1]!], [t.edgeIds[t.leg]!]), t.t),
          ];
          return done.length > 1 ? (
            <Polyline
              key={`done-${t.id}`}
              positions={done}
              pathOptions={{ className: "al-plan al-plan--done", interactive: false }}
            />
          ) : null;
        })}

      {pulseKind && pulseLine.length > 1 && (
        <Pulse key={stepKey} line={pulseLine} kind={pulseKind} ms={pulseMs} />
      )}

      {/* Weights on the edges, as on the board (graph view), and the freight arc at all times. */}
      {EDGES.map((e) => {
        const isFreight = e.id === freightEdge;
        if (graphT < 0.5 && !isFreight) return null;
        const pts = line(e.id);
        // The freight label sits near the Fatick end, to the right of the road, clear of Mbour and Diourbel.
        const mid = pts[Math.floor(pts.length * (isFreight ? 0.3 : 0.5))];
        if (!mid) return null;
        const ab = weightOf(e.a, e.b, e.id);
        const ba = weightOf(e.b, e.a, e.id);
        let html: string;
        if (ab === undefined && ba === undefined) return null;
        if (ab === ba)
          html = `<span class="al-w${e.toll > 0 ? " al-w--toll" : ""}">${fmt(ab)}</span>`;
        else {
          const neg = (w?: number) => (w !== undefined && w < 0 ? " al-w--neg" : "");
          const [x, y, wxy, wyx] =
            freight && e.a === freight.from ? [e.a, e.b, ab, ba] : [e.b, e.a, ba, ab];
          html = `<span class="al-w al-w--pair"><span class="${neg(wxy)}">${cityShort(x)}→${cityShort(y)} ${fmt(wxy)}</span><span class="${neg(wyx)}">${cityShort(y)}→${cityShort(x)} ${fmt(wyx)}</span></span>`;
        }
        return (
          <Marker
            key={`w-${e.id}`}
            position={mid}
            icon={divIcon(
              `<div class="al-wrap${isFreight ? " al-wrap--freight" : ""}">${html}</div>`,
            )}
            interactive={false}
            zIndexOffset={200}
          />
        );
      })}

      {journey?.incident &&
        (() => {
          const pts = line(journey.incident.edgeId);
          const mid = pts[Math.floor(pts.length / 2)];
          return mid ? (
            <Marker
              position={mid}
              interactive={false}
              zIndexOffset={1500}
              icon={divIcon(
                `<div class="al-incident"><span class="al-incident__icon">${ALERT_SVG}</span><span class="al-incident__label">${journey.incident.label}</span></div>`,
              )}
            />
          ) : null;
        })()}

      {HUBS.map((h) => {
        const d = step.dist[h.id];
        const finite = d !== undefined && Number.isFinite(d);
        const isSettled = settled.has(h.id);
        const isCurrent =
          step.node === h.id &&
          ["extract", "relax", "blocked-settled", "stale", "init"].includes(step.kind);
        const state = !showValues
          ? "plain"
          : algo === "dijkstra"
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
            ? `<span class="al-ghost">${fmt(step.after)} ?</span>`
            : "";
        const struck =
          step.kind === "relax" && step.node === h.id
            ? `<s class="al-old">${fmt(step.before)}</s>`
            : "";
        const role =
          (h.id === origin ? " al-node--source" : h.id === target ? " al-node--target" : "") +
          (routeNodes.includes(h.id) ? " al-node--route" : "");
        const value = showValues ? `<span class="al-d">${struck}${fmt(d)}</span>${ghost}` : "";
        const html = `<div class="al-node al-node--side-${LABEL_SIDE[h.id] ?? "right"} al-node--${state}${isCurrent && showValues ? " al-node--current" : ""}${inCycle ? " al-node--cycle" : ""}${role}">
          <span class="al-dot">${showValues && isSettled ? LOCK : ""}</span>
          <span class="al-label"><span class="al-name">${h.city}</span>${value}</span>
        </div>`;
        return (
          <Marker
            key={h.id}
            position={hubAt(h.id, graphT)}
            icon={divIcon(html)}
            interactive={false}
            zIndexOffset={isCurrent ? 1000 : 500}
          />
        );
      })}

      {routeLabel && (
        <Marker
          position={hubAt(target, graphT)}
          interactive={false}
          zIndexOffset={2000}
          icon={divIcon(
            `<div class="al-route-badge${routeWarn ? " al-route-badge--warn" : ""}${LABEL_SIDE[target] === "left" ? " al-route-badge--east" : ""}">${routeLabel}</div>`,
          )}
        />
      )}

      {journey?.trucks.map((t) => {
        const leg = path([t.nodes[t.leg]!, t.nodes[t.leg + 1]!], [t.edgeIds[t.leg]!]);
        const here = sliceLine(leg, t.t);
        const pos = here[here.length - 1] ?? hubAt(t.nodes[0]!, graphT);
        return (
          <Marker
            key={t.id}
            position={pos}
            interactive={false}
            zIndexOffset={t.ghost ? 1700 : 1800}
            icon={divIcon(
              `<div class="al-truck${t.ghost ? " al-truck--ghost" : ""}"><span class="al-truck__icon">${TRUCK_SVG}</span><span class="al-truck__label">${t.label}</span></div>`,
            )}
          />
        );
      })}
    </>
  );
}

export default function AlgoMap(props: AlgoMapProps) {
  const { graphT } = props;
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
      <GeoJSON
        data={basemap as GeoJSON.FeatureCollection}
        style={(f) => ({
          className: `al-land al-land--${String(f?.properties?.code ?? "xx").toLowerCase()}`,
          fillOpacity: 1 - graphT * 0.65,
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
      <Layers {...props} />
    </MapContainer>
  );
}
