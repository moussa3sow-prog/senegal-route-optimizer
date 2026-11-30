import {
  EDGES,
  HUBS,
  PERTURBATIONS,
  TRUCK_TIME_FACTOR,
  type Perturbation,
  type RoadEdge,
  type Vehicle,
} from "@/data/network";
import { kShortestPaths, type Arc, type Graph } from "@/lib/dijkstra";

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
export function edgeMetrics(edge: RoadEdge, vehicle: Vehicle, active: readonly string[]): EdgeMetrics {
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

/** The graph Dijkstra runs on: one arc per direction of every open road, weighted by the criterion. */
export function buildGraph(criterion: Criterion, vehicle: Vehicle, active: readonly string[]): Graph {
  const arcs: Arc[] = [];
  for (const edge of EDGES) {
    const m = edgeMetrics(edge, vehicle, active);
    if (m.closed) continue; // a closed road is removed, never given an arbitrary weight
    const weight = weightOf(m, criterion);
    arcs.push({ id: `${edge.id}:${edge.a}>${edge.b}`, from: edge.a, to: edge.b, weight, edgeId: edge.id });
    arcs.push({ id: `${edge.id}:${edge.b}>${edge.a}`, from: edge.b, to: edge.a, weight, edgeId: edge.id });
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
