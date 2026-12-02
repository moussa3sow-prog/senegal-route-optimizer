import {
  EDGES,
  HUBS,
  PERTURBATIONS,
  TRUCK_TIME_FACTOR,
  type Perturbation,
  type RoadEdge,
  type Vehicle,
} from "@/data/network";
import { dijkstra, kShortestPaths, pathTo, type Arc, type Graph } from "@/lib/dijkstra";

export type Criterion = "cost" | "distance" | "duration";

export type EdgeMetrics = {
  closed: boolean;
  km: number;
  minutes: number;
  transport: number;
  toll: number;
  cost: number;
  perturbations: Perturbation[];
};

export type Leg = EdgeMetrics & { edgeId: string; from: string; to: string; road: string };

export type RouteOption = {
  nodes: string[];
  edgeIds: string[];
  legs: Leg[];
  km: number;
  minutes: number;
  transport: number;
  toll: number;
  cost: number;
};

/** Edge values for a vehicle under the active perturbations. Weights never go negative. */
export function edgeMetrics(
  edge: RoadEdge,
  vehicle: Vehicle,
  active: readonly string[],
): EdgeMetrics {
  const perturbations = PERTURBATIONS.filter((p) => p.edgeId === edge.id && active.includes(p.id));
  const costFactor = perturbations.reduce((f, p) => f * p.costFactor, 1);
  const timeFactor = perturbations.reduce((f, p) => f * p.timeFactor, 1);
  const transport = Math.round(edge.km * vehicle.ratePerKm * costFactor);
  const toll = edge.toll + perturbations.reduce((s, p) => s + p.tollExtra, 0);
  return {
    closed: perturbations.some((p) => p.closed),
    km: edge.km,
    minutes: Math.round(edge.minutes * TRUCK_TIME_FACTOR * timeFactor),
    transport,
    toll,
    cost: transport + toll,
    perturbations,
  };
}

const weightOf = (m: EdgeMetrics, criterion: Criterion) =>
  criterion === "cost" ? m.cost : criterion === "distance" ? m.km : m.minutes;

/** A paid load on one direction of a road: on the cost criterion it lowers that arc only. */
export type Freight = { from: string; to: string; revenue: number };

/**
 * The directed graph the algorithms run on: one arc per direction of every open road, weighted by the
 * criterion. Each direction has its own weight: a freight revenue applies to its direction only, so a
 * paid load never turns the return trip into a free loop by mistake.
 */
export function buildGraph(
  criterion: Criterion,
  vehicle: Vehicle,
  active: readonly string[],
  freight: readonly Freight[] = [],
): Graph {
  const arcs: Arc[] = [];
  const revenue = (from: string, to: string) =>
    criterion === "cost"
      ? freight.filter((f) => f.from === from && f.to === to).reduce((s, f) => s + f.revenue, 0)
      : 0;
  for (const edge of EDGES) {
    const m = edgeMetrics(edge, vehicle, active);
    if (m.closed) continue; // a closed road is removed, never given an arbitrary weight
    const weight = weightOf(m, criterion);
    arcs.push({
      id: `${edge.id}:${edge.a}>${edge.b}`,
      from: edge.a,
      to: edge.b,
      weight: weight - revenue(edge.a, edge.b),
      edgeId: edge.id,
    });
    arcs.push({
      id: `${edge.id}:${edge.b}>${edge.a}`,
      from: edge.b,
      to: edge.a,
      weight: weight - revenue(edge.b, edge.a),
      edgeId: edge.id,
    });
  }
  return { nodes: HUBS.map((h) => h.id), arcs };
}

export function computeRoutes(input: {
  origin: string;
  destination: string;
  criterion: Criterion;
  vehicle: Vehicle;
  active: readonly string[];
  k?: number;
}): RouteOption[] {
  if (input.origin === input.destination) return [];
  const graph = buildGraph(input.criterion, input.vehicle, input.active);
  return kShortestPaths(graph, input.origin, input.destination, input.k ?? 3).map((path) => {
    const legs: Leg[] = path.arcs.map((arc) => {
      const edge = EDGES.find((e) => e.id === arc.edgeId)!;
      return {
        ...edgeMetrics(edge, input.vehicle, input.active),
        edgeId: edge.id,
        from: arc.from,
        to: arc.to,
        road: edge.road,
      };
    });
    const sum = (pick: (l: Leg) => number) => legs.reduce((s, l) => s + pick(l), 0);
    return {
      nodes: path.nodes,
      edgeIds: legs.map((l) => l.edgeId),
      legs,
      km: Math.round(sum((l) => l.km) * 10) / 10,
      minutes: sum((l) => l.minutes),
      transport: sum((l) => l.transport),
      toll: sum((l) => l.toll),
      cost: sum((l) => l.cost),
    };
  });
}

/** One way out of a vertex during live navigation: the segment itself plus Dijkstra's best continuation. */
export type Candidate = {
  to: string;
  edgeId: string;
  leg: Leg;
  /** Segment value in the chosen criterion. */
  weight: number;
  /** Dijkstra cost from `to` to the destination, null when closed or a dead end. */
  remaining: number | null;
  total: number | null;
  /** Vertices after the current one, ending at the destination. */
  nodes: string[];
  /** Edges travelled, the segment first. */
  edgeIds: string[];
  km: number;
  minutes: number;
  cost: number;
  stats: { extractions: number; relaxations: number };
  /** True when the truck has to go back through a vertex it already visited (dead end). */
  backtrack: boolean;
};

/**
 * The decision at a vertex: for every neighbour not yet visited, segment weight + Dijkstra from that
 * neighbour to the destination (visited vertices blocked, so the truck never loops). Cheapest first.
 */
export function decisionAt(input: {
  node: string;
  destination: string;
  visited: readonly string[];
  criterion: Criterion;
  vehicle: Vehicle;
  active: readonly string[];
}): Candidate[] {
  const graph = buildGraph(input.criterion, input.vehicle, input.active);
  const strict = candidatesAt(input, graph, new Set([...input.visited, input.node]), false);
  if (strict.some((c) => c.total !== null)) return strict;
  // Dead end (a road closed while driving): a real truck turns back. Visited vertices are allowed again,
  // only the current one stays blocked so the rest of the trip is still a simple path.
  const back = candidatesAt(input, graph, new Set([input.node]), true);
  return back.some((c) => c.total !== null) ? back : strict;
}

function candidatesAt(
  input: {
    node: string;
    destination: string;
    criterion: Criterion;
    vehicle: Vehicle;
    active: readonly string[];
  },
  graph: Graph,
  blocked: Set<string>,
  backtrack: boolean,
): Candidate[] {
  const out: Candidate[] = [];
  for (const edge of EDGES) {
    if (edge.a !== input.node && edge.b !== input.node) continue;
    const to = edge.a === input.node ? edge.b : edge.a;
    if (to === input.node || (blocked.has(to) && !backtrack)) continue;
    const m = edgeMetrics(edge, input.vehicle, input.active);
    const weight = weightOf(m, input.criterion);
    const result = m.closed ? null : dijkstra(graph, to, { nodes: blocked });
    const rest = result ? pathTo(result, to, input.destination) : null;
    const all = [
      m,
      ...(rest?.arcs ?? []).map((arc) =>
        edgeMetrics(
          EDGES.find((e) => e.id === arc.edgeId)!,
          input.vehicle,
          input.active,
        ),
      ),
    ];
    const sum = (pick: (x: EdgeMetrics) => number) => all.reduce((s, x) => s + pick(x), 0);
    out.push({
      to,
      edgeId: edge.id,
      leg: { ...m, edgeId: edge.id, from: input.node, to, road: edge.road },
      weight,
      remaining: rest ? rest.cost : null,
      total: rest ? weight + rest.cost : null,
      nodes: rest ? rest.nodes : [to],
      edgeIds: [edge.id, ...(rest?.arcs ?? []).map((arc) => arc.edgeId)],
      km: sum((x) => x.km),
      minutes: sum((x) => x.minutes),
      cost: sum((x) => x.cost),
      stats: result?.stats ?? { extractions: 0, relaxations: 0 },
      backtrack,
    });
  }
  return out.sort((a, b) => (a.total ?? Infinity) - (b.total ?? Infinity));
}

/** Vehicles allowed to carry a load: available and large enough, cheapest rate first. */
export function eligibleVehicles(vehicles: readonly Vehicle[], weightT: number): Vehicle[] {
  return vehicles
    .filter((v) => v.status === "Disponible" && v.capacityT >= weightT)
    .sort((a, b) => a.ratePerKm - b.ratePerKm);
}

const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
export const fmtInt = (n: number) => group(String(Math.round(n)));
export const fmtFcfa = (n: number) => `${fmtInt(n)}\u00a0FCFA`;
export const fmtKm = (n: number) => `${n.toFixed(1).replace(".", ",")}\u00a0km`;
export const fmtDuration = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h === 0 ? `${m}\u00a0min` : `${h}\u00a0h\u00a0${String(m).padStart(2, "0")}`;
};
export const fmtCriterion = (value: number, criterion: Criterion) =>
  criterion === "cost"
    ? fmtFcfa(value)
    : criterion === "distance"
      ? fmtKm(value)
      : fmtDuration(value);
