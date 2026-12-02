import L from "leaflet";
import { useMemo, useState } from "react";
import { useMap, useMapEvent } from "react-leaflet";

import raw from "@/data/road-geometries.json";
import { EDGES } from "@/data/network";

export type LatLng = [number, number];

const geometries = raw as unknown as Record<string, { pts: LatLng[] }>;

export function edgeLine(edgeId: string): LatLng[] {
  return geometries[edgeId]?.pts ?? [];
}

/** Road polyline of a path, each edge oriented in the direction it is travelled. */
export function pathLine(nodes: string[], edgeIds: string[]): LatLng[] {
  const line: LatLng[] = [];
  edgeIds.forEach((edgeId, i) => {
    const edge = EDGES.find((e) => e.id === edgeId);
    const pts = edgeLine(edgeId);
    const oriented = edge && edge.a === nodes[i] ? pts : [...pts].reverse();
    line.push(...oriented);
  });
  return line;
}

/** The part of a polyline from its start up to a fraction (0..1) of its length. */
export function sliceLine(line: LatLng[], fraction: number): LatLng[] {
  const first = line[0];
  if (!first || fraction <= 0) return first ? [first] : [];
  if (fraction >= 1) return line;
  const lengths: number[] = [];
  let total = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!;
    const b = line[i]!;
    const d = Math.hypot(b[0] - a[0], (b[1] - a[1]) * Math.cos((a[0] * Math.PI) / 180));
    lengths.push(d);
    total += d;
  }
  let target = fraction * total;
  const out: LatLng[] = [first];
  for (let i = 0; i < lengths.length; i++) {
    const d = lengths[i]!;
    const a = line[i]!;
    const b = line[i + 1]!;
    if (target <= d) {
      const t = d === 0 ? 0 : target / d;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      return out;
    }
    out.push(b);
    target -= d;
  }
  return out;
}

/**
 * Parallel roads between the same two cities (motorway and national road) would be drawn on top of
 * each other. Each gets a side (−1 / +1, the tolled road first) and is drawn a few pixels apart,
 * tapering to zero at both cities so the two lines visibly leave from and meet at the same hub.
 */
export const PARALLEL_SIDE: Record<string, number> = (() => {
  const groups = new Map<string, typeof EDGES>();
  for (const e of EDGES) {
    const key = [e.a, e.b].sort().join("|");
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const side: Record<string, number> = {};
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((x, y) => y.toll - x.toll || (x.id < y.id ? -1 : 1));
    sorted.forEach((e, i) => (side[e.id] = i - (sorted.length - 1) / 2));
  }
  return side;
})();

export const PARALLEL_GAP_PX = 5;

/** Offsets a line by `px` screen pixels at the map's current zoom (positive = left of the a → b direction). */
export function offsetLine(map: L.Map, pts: LatLng[], px: number): LatLng[] {
  if (!px || pts.length < 2) return pts;
  const zoom = map.getZoom();
  const P = pts.map((p) => map.project(p, zoom));
  const cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1]! + P[i]!.distanceTo(P[i - 1]!));
  const total = cum[cum.length - 1] || 1;
  const taper = Math.min(total * 0.18, 40);
  return P.map((p, i) => {
    const a = P[Math.max(0, i - 1)]!;
    const b = P[Math.min(P.length - 1, i + 1)]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const k = Math.min(1, cum[i]! / taper, (total - cum[i]!) / taper);
    const ll = map.unproject(
      L.point(p.x + (-(b.y - a.y) / len) * px * k, p.y + ((b.x - a.x) / len) * px * k),
      zoom,
    );
    return [ll.lat, ll.lng] as LatLng;
  });
}

/** Road lines as drawn on this map (parallel roads separated), recomputed when the zoom changes. */
export function useRoadLines(
  transform?: (edgeId: string, pts: LatLng[]) => LatLng[],
  gapScale = 1,
) {
  const map = useMap();
  const [zoom, setZoom] = useState(() => map.getZoom());
  useMapEvent("zoomend", () => setZoom(map.getZoom()));
  return useMemo(() => {
    const cache = new Map<string, LatLng[]>();
    const line = (edgeId: string): LatLng[] => {
      const hit = cache.get(edgeId);
      if (hit) return hit;
      const raw = transform ? transform(edgeId, edgeLine(edgeId)) : edgeLine(edgeId);
      const side = PARALLEL_SIDE[edgeId] ?? 0;
      const out = side ? offsetLine(map, raw, side * 2 * PARALLEL_GAP_PX * gapScale) : raw;
      cache.set(edgeId, out);
      return out;
    };
    const path = (nodes: string[], edgeIds: string[]): LatLng[] =>
      edgeIds.flatMap((edgeId, i) => {
        const edge = EDGES.find((e) => e.id === edgeId);
        const pts = line(edgeId);
        return edge && edge.a === nodes[i] ? pts : [...pts].reverse();
      });
    return { line, path, zoom };
  }, [map, zoom, transform, gapScale]);
}
