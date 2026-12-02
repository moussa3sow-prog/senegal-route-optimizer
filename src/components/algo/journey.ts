// Act 2: the unexpected event. A clock, a truck following Dijkstra's plan (criterion: duration),
// an accident announced while driving, Dijkstra run again from the next vertex, and a "ghost" truck
// that keeps the old plan, so the value of recomputing is seen, not told.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { EDGES, ORDER } from "@/data/network";
import type { Graph } from "@/lib/dijkstra";
import { buildGraph, edgeMetrics } from "@/lib/routing";
import { traceDijkstra, tracePath, type Step, type Trace } from "@/lib/trace";

import { city, TRUCK } from "./scenario";

export const DEPART = 6 * 60 + 30; // 06:30
const BLOCKED_UNTIL = 11 * 60; // the motorway reopens at 11:00
const ANNOUNCE_AFTER = 6; // minutes after leaving the vertex before the decision point
const SIM_MIN_PER_SEC = 6; // at speed ×1, one real second = 6 simulated minutes

export const clock = (m: number) => {
  const t = Math.round(m);
  return `${String(Math.floor(t / 60) % 24).padStart(2, "0")} h ${String(t % 60).padStart(2, "0")}`;
};
/** "Autoroute Mbour–Fatick–Kaolack" → "autoroute Mbour–Fatick–Kaolack", for use inside a sentence. */
export const roadName = (road: string) => road.replace(/^Autoroute/, "autoroute");

export const fmtMin = (n: number | undefined) => {
  if (n === undefined || !Number.isFinite(n)) return "∞";
  const t = Math.round(n);
  return t < 60 ? `${t} min` : `${Math.floor(t / 60)} h ${String(t % 60).padStart(2, "0")}`;
};

type Segment =
  | { kind: "drive"; leg: number; t0: number; t1: number }
  | { kind: "wait"; leg: number; t0: number; t1: number };
export type Schedule = { nodes: string[]; edgeIds: string[]; segments: Segment[]; arrival: number };
export type TruckState = {
  id: string;
  nodes: string[];
  edgeIds: string[];
  leg: number;
  t: number;
  ghost: boolean;
  label: string;
};

const minutesOf = (graph: Graph, edgeId: string, from: string) =>
  graph.arcs.find((a) => a.edgeId === edgeId && a.from === from)!.weight;

/** Drive a path from time t, optionally waiting at the start of one leg until a given time. */
function schedule(
  graph: Graph,
  nodes: string[],
  edgeIds: string[],
  start: number,
  waitAt?: { leg: number; until: number },
): Schedule {
  const segments: Segment[] = [];
  let t = start;
  edgeIds.forEach((edgeId, leg) => {
    if (waitAt && waitAt.leg === leg && t < waitAt.until) {
      segments.push({ kind: "wait", leg, t0: t, t1: waitAt.until });
      t = waitAt.until;
    }
    const d = minutesOf(graph, edgeId, nodes[leg]!);
    segments.push({ kind: "drive", leg, t0: t, t1: t + d });
    t += d;
  });
  return { nodes, edgeIds, segments, arrival: t };
}

/** Where a truck is at time T: on which leg, and how far along it (0..1). */
function positionAt(s: Schedule, T: number): { leg: number; t: number; waiting: boolean } {
  for (const seg of s.segments) {
    if (T < seg.t0) return { leg: seg.leg, t: 0, waiting: false };
    if (T <= seg.t1)
      return seg.kind === "wait"
        ? { leg: seg.leg, t: 0, waiting: true }
        : {
            leg: seg.leg,
            t: seg.t1 === seg.t0 ? 1 : (T - seg.t0) / (seg.t1 - seg.t0),
            waiting: false,
          };
  }
  return { leg: s.edgeIds.length - 1, t: 1, waiting: false };
}

const costOf = (edgeIds: string[]) =>
  edgeIds.reduce(
    (sum, id) =>
      sum +
      edgeMetrics(
        EDGES.find((e) => e.id === id)!,
        TRUCK,
        [],
      ).cost,
    0,
  );
const kmOf = (edgeIds: string[]) =>
  edgeIds.reduce((sum, id) => sum + EDGES.find((e) => e.id === id)!.km, 0);

/** Everything about the scenario is derived from the network: nothing is typed by hand but the accident. */
export function buildScenario() {
  const origin = ORDER.originId;
  const destination = ORDER.destinationId;
  const graph0 = buildGraph("duration", TRUCK, []);
  const trace0 = traceDijkstra(graph0, origin);
  const plan0 = tracePath(trace0, destination)!;
  const edgeIds0 = plan0.arcs.map((a) => a.edgeId);
  const n = edgeIds0.length;

  // The accident blocks the last leg of the plan; it is announced while the truck drives the leg before.
  const incidentEdge = edgeIds0[n - 1]!;
  const decisionLeg = n - 1;
  const decisionNode = plan0.nodes[decisionLeg]!;
  const original = schedule(graph0, plan0.nodes, edgeIds0, DEPART);
  const announceAt =
    original.segments.find((s) => s.kind === "drive" && s.leg === decisionLeg - 1)!.t0 +
    ANNOUNCE_AFTER;
  const decisionAt = original.segments.find((s) => s.kind === "drive" && s.leg === decisionLeg)!.t0;
  const travel = minutesOf(graph0, incidentEdge, decisionNode);
  const wait = Math.max(0, BLOCKED_UNTIL - decisionAt);

  // At the decision vertex the blocked motorway costs its remaining waiting time plus its travel time.
  // The blocked road starts at this vertex, so this static weight is exact.
  const graph1: Graph = {
    ...graph0,
    arcs: graph0.arcs.map((a) =>
      a.edgeId === incidentEdge ? { ...a, weight: a.weight + wait } : a,
    ),
  };
  // Early stop: as soon as the destination is extracted its duration is final, no need to explore the rest.
  const trace1 = traceDijkstra(graph1, decisionNode, { stopAt: destination });
  const rest = tracePath(trace1, destination)!;
  const newNodes = [...plan0.nodes.slice(0, decisionLeg), ...rest.nodes];
  const newEdgeIds = [...edgeIds0.slice(0, decisionLeg), ...rest.arcs.map((a) => a.edgeId)];

  const real = schedule(graph0, newNodes, newEdgeIds, DEPART);
  const ghost = schedule(graph0, plan0.nodes, edgeIds0, DEPART, {
    leg: decisionLeg,
    until: BLOCKED_UNTIL,
  });
  const road = (id: string) => EDGES.find((e) => e.id === id)!;

  return {
    origin,
    destination,
    graph0,
    graph1,
    trace0,
    trace1,
    plan0: { nodes: plan0.nodes, edgeIds: edgeIds0 },
    plan1: { nodes: newNodes, edgeIds: newEdgeIds },
    incident: {
      edgeId: incidentEdge,
      announceAt,
      until: BLOCKED_UNTIL,
      from: decisionNode,
      to: plan0.nodes[n]!,
      road: road(incidentEdge).road,
      travel,
    },
    decision: { node: decisionNode, at: decisionAt, wait },
    original,
    real,
    ghost,
    cost: { real: costOf(newEdgeIds), ghost: costOf(edgeIds0) },
    km: { real: kmOf(newEdgeIds), ghost: kmOf(edgeIds0) },
    changed: newEdgeIds.join() !== edgeIds0.join(),
  };
}

export type Scenario = ReturnType<typeof buildScenario>;
export type Phase = "ready" | "driving" | "alert" | "recompute" | "racing" | "done";

export function useJourney(active: boolean) {
  const sc = useMemo(buildScenario, []);
  const [phase, setPhase] = useState<Phase>("ready");
  const [now, setNow] = useState(DEPART);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [stepIndex, setStepIndex] = useState(0);
  const alerted = useRef(false);
  // Step-by-step mode ("Suivant"): the clock stops at each event instead of running through.
  const manual = useRef(false);

  const reset = useCallback(() => {
    setPhase("ready");
    setNow(DEPART);
    setPlaying(false);
    setStepIndex(0);
    alerted.current = false;
    manual.current = false;
  }, []);

  useEffect(() => {
    if (!active) setPlaying(false);
  }, [active]);

  const end = Math.max(sc.real.arrival, sc.ghost.arrival);

  // The clock runs while driving and racing; it stops for the alert and the recomputation.
  useEffect(() => {
    if (!playing || !(phase === "driving" || phase === "racing")) return;
    let frame = 0;
    let last = performance.now();
    const tick = (t: number) => {
      const dt = (t - last) / 1000;
      last = t;
      setNow((m) => {
        // Once the recomputed truck has arrived, the wait of the ghost runs twice as fast.
        const boost = phase === "racing" && m >= sc.real.arrival ? 2.5 : 1;
        const next = m + dt * SIM_MIN_PER_SEC * speed * boost;
        if (phase === "driving" && !alerted.current && next >= sc.incident.announceAt) {
          alerted.current = true;
          setPhase("alert");
          if (manual.current) setPlaying(false);
          return sc.incident.announceAt;
        }
        if (phase === "driving" && next >= sc.decision.at) {
          setPhase("recompute");
          setStepIndex(0);
          if (manual.current) setPlaying(false);
          return sc.decision.at;
        }
        if (
          phase === "racing" &&
          manual.current &&
          m < sc.real.arrival &&
          next >= sc.real.arrival
        ) {
          setPlaying(false);
          return sc.real.arrival;
        }
        if (phase === "racing" && next >= end) {
          setPhase("done");
          setPlaying(false);
          return end;
        }
        return next;
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, phase, speed, sc, end]);

  // The alert stays on screen, then driving resumes.
  useEffect(() => {
    if (phase !== "alert" || !playing) return;
    const timer = setTimeout(() => setPhase("driving"), 3200 / Math.min(speed, 2));
    return () => clearTimeout(timer);
  }, [phase, playing, speed]);

  // Dijkstra replayed from the decision vertex, then the race starts.
  const steps1 = sc.trace1.steps;
  useEffect(() => {
    if (phase !== "recompute" || !playing) return;
    if (stepIndex >= steps1.length - 1) {
      const timer = setTimeout(() => setPhase("racing"), 2600 / speed);
      return () => clearTimeout(timer);
    }
    const s = steps1[stepIndex]!;
    const wait =
      s.kind === "extract" ? 1500 : s.kind === "relax" ? 1100 : s.kind === "init" ? 1600 : 450;
    const timer = setTimeout(() => setStepIndex((i) => i + 1), wait / speed);
    return () => clearTimeout(timer);
  }, [phase, playing, stepIndex, steps1, speed]);

  /**
   * "Suivant": move to the next event and stop there. Driving to the alert, then to the decision vertex,
   * then one Dijkstra step per click, then the arrival of the recomputed truck, then the ghost's.
   */
  const stepNext = () => {
    manual.current = true;
    if (phase === "done") {
      reset();
      return;
    }
    if (phase === "ready") {
      setPhase("driving");
      setPlaying(true);
    } else if (phase === "alert") {
      setPhase("driving");
      setPlaying(true);
    } else if (phase === "recompute") {
      setPlaying(false);
      if (stepIndex < steps1.length - 1) setStepIndex((i) => i + 1);
      else {
        setPhase("racing");
        setPlaying(true);
      }
    } else {
      setPlaying(true);
    }
  };

  const start = () => {
    manual.current = false;
    if (phase === "done") reset();
    if (phase === "ready" || phase === "done") setPhase("driving");
    setPlaying(true);
  };
  const skipToIncident = () => {
    alerted.current = false;
    setStepIndex(0);
    setNow(sc.incident.announceAt - 4);
    setPhase("driving");
    setPlaying(true);
  };

  // Trucks on the map.
  const after = phase === "racing" || phase === "done";
  const before = !after;
  const realSched = before ? sc.original : sc.real;
  const p = positionAt(realSched, now);
  const trucks: TruckState[] = [
    {
      id: "real",
      nodes: realSched.nodes,
      edgeIds: realSched.edgeIds,
      leg: p.leg,
      t: p.t,
      ghost: false,
      label:
        now >= sc.real.arrival && after
          ? `${TRUCK.id} · arrivé ${clock(sc.real.arrival)}`
          : `${TRUCK.id}`,
    },
  ];
  if (after) {
    const g = positionAt(sc.ghost, now);
    trucks.push({
      id: "ghost",
      nodes: sc.ghost.nodes,
      edgeIds: sc.ghost.edgeIds,
      leg: g.leg,
      t: g.t,
      ghost: true,
      label: g.waiting
        ? `Fantôme · bloqué, attend ${fmtMin(sc.incident.until - now)}`
        : now >= sc.ghost.arrival
          ? `Fantôme · arrivé ${clock(sc.ghost.arrival)}`
          : "Fantôme · ancien plan",
    });
  }

  const incidentVisible =
    phase !== "ready" && (phase !== "driving" || alerted.current) && now < sc.incident.until;
  const recomputeStep: Step | null =
    phase === "recompute" ? steps1[Math.min(stepIndex, steps1.length - 1)]! : null;

  // Logbook: what has happened so far, in order.
  const log = useMemo(() => {
    const items: { at: number; text: string; tone: "info" | "alert" | "algo" | "done" }[] = [];
    items.push({
      at: DEPART,
      tone: "info",
      text: `Départ de ${city(sc.origin)}. Plan Dijkstra (durée) : ${sc.plan0.nodes.map(city).join(" › ")}, arrivée prévue ${clock(sc.original.arrival)}.`,
    });
    sc.original.segments.forEach((s) => {
      if (s.kind === "drive" && s.leg > 0 && s.t0 < sc.decision.at)
        items.push({ at: s.t0, tone: "info", text: `Passage à ${city(sc.plan0.nodes[s.leg]!)}.` });
    });
    items.push({
      at: sc.incident.announceAt,
      tone: "alert",
      text: `Alerte : accident sur l'${roadName(sc.incident.road)} entre ${city(sc.incident.from)} et ${city(sc.incident.to)}, voies bloquées jusqu'à ${clock(sc.incident.until)}. Pas de demi-tour possible : décision à ${city(sc.decision.node)}.`,
    });
    return items;
  }, [sc]);
  const visibleLog = [
    ...log.filter(
      (l) => l.at <= now && (l.tone !== "alert" || alerted.current || phase !== "driving"),
    ),
    ...(phase === "recompute" || after
      ? [
          {
            at: sc.decision.at,
            tone: "algo" as const,
            text: `Arrivée à ${city(sc.decision.node)} : Dijkstra relancé depuis ce sommet. L'autoroute bloquée pèse ${fmtMin(sc.decision.wait)} d'attente + ${fmtMin(sc.incident.travel)} de trajet.`,
          },
        ]
      : []),
    ...(after
      ? [
          {
            at: sc.decision.at,
            tone: "algo" as const,
            text: `Nouveau plan : ${sc.plan1.nodes.slice(sc.plan0.nodes.indexOf(sc.decision.node)).map(city).join(" › ")}, arrivée prévue ${clock(sc.real.arrival)}.`,
          },
        ]
      : []),
    ...(after && now >= sc.real.arrival
      ? [
          {
            at: sc.real.arrival,
            tone: "done" as const,
            text: `${TRUCK.id} arrive à ${city(sc.destination)}.`,
          },
        ]
      : []),
    ...(phase === "done"
      ? [
          {
            at: sc.ghost.arrival,
            tone: "done" as const,
            text: `Le camion fantôme arrive à ${city(sc.destination)}.`,
          },
        ]
      : []),
  ];

  return {
    sc,
    phase,
    now,
    playing,
    setPlaying,
    speed,
    setSpeed,
    start,
    reset,
    skipToIncident,
    stepNext,
    trucks,
    incidentVisible,
    recomputeStep,
    stepIndex,
    steps1,
    log: visibleLog,
    progress: (now - DEPART) / (end - DEPART),
  };
}

export type Journey = ReturnType<typeof useJourney>;
export type { Trace };
