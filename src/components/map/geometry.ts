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
