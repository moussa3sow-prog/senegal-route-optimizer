// Traced versions of Dijkstra and Bellman-Ford: every elementary operation is recorded with a snapshot
// of the state, so the screen can replay the exact run (forward, backward, step by step).
// The animation never computes anything itself: everything it shows comes from these traces.

import type { Arc, Graph } from "@/lib/dijkstra";

export type HeapEntry = { key: number; node: string };

export type Counters = {
  extractions: number;
  /** Arcs looked at (every arc leaving an extracted vertex, or every arc of a Bellman-Ford pass). */
  examined: number;
  /** Relaxations that lowered a distance. */
  improved: number;
  /** Heap entries popped but ignored because their vertex was already settled (lazy deletion). */
  stale: number;
  /** Key comparisons inside the heap. */
  comparisons: number;
  passes: number;
};

export type StepKind =
  | "init"
  | "extract"
  | "stale"
  | "relax"
  | "no-improve"
  | "blocked-settled"
  | "finish"
  | "pass-start"
  | "pass-end"
  | "early-stop"
  | "check"
  | "cycle"
  | "no-cycle"
  /** Reading the path: one π pointer followed backwards from the target. */
  | "backtrack"
  /** Path fully read, from source to target. */
  | "route";

export type Step = {
  kind: StepKind;
  node?: string;
  arc?: Arc;
  /** Value before / after a relaxation, or the candidate value of an ignored arc. */
  before?: number;
  after?: number;
  pass?: number;
  /** State after this step. */
  dist: Record<string, number>;
  prev: Record<string, Arc | undefined>;
  settled: string[];
  /** Heap as an array (index i has children 2i+1 and 2i+2). Dijkstra only. */
  heap: HeapEntry[];
  counters: Counters;
  /** Vertices of a detected negative cycle, in travel order. */
  cycle?: string[];
  /** Arc ids of the path read so far by following π back from the target (backtrack / route steps). */
  pathArcs?: string[];
};

export type Trace = {
  algorithm: "dijkstra" | "bellman-ford";
  source: string;
  steps: Step[];
  dist: Record<string, number>;
  prev: Record<string, Arc | undefined>;
  negativeCycle: string[] | null;
};

const zero = (): Counters => ({
  extractions: 0,
  examined: 0,
  improved: 0,
  stale: 0,
  comparisons: 0,
  passes: 0,
});

/** Strict order used everywhere: smaller key first, ties broken by vertex id, so every run is identical. */
export const before = (a: HeapEntry, b: HeapEntry) =>
  a.key < b.key || (a.key === b.key && a.node < b.node);

class TracedHeap {
  items: HeapEntry[] = [];
  constructor(private counters: Counters) {}
  private less(a: HeapEntry, b: HeapEntry) {
    this.counters.comparisons++;
    return before(a, b);
  }
  push(item: HeapEntry) {
    const h = this.items;
    h.push(item);
    let i = h.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less(h[i]!, h[parent]!)) break;
      [h[parent], h[i]] = [h[i]!, h[parent]!];
      i = parent;
    }
  }
  pop(): HeapEntry | undefined {
    const h = this.items;
    const top = h[0];
    const last = h.pop();
    if (h.length > 0 && last) {
      h[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < h.length && this.less(h[l]!, h[m]!)) m = l;
        if (r < h.length && this.less(h[r]!, h[m]!)) m = r;
        if (m === i) break;
        [h[m], h[i]] = [h[i]!, h[m]!];
        i = m;
      }
    }
    return top;
  }
}

function outgoing(graph: Graph) {
  const out = new Map<string, Arc[]>();
  for (const n of graph.nodes) out.set(n, []);
  for (const arc of graph.arcs) out.get(arc.from)?.push(arc);
  // Fixed exploration order: by target id, then arc id.
  for (const list of out.values())
    list.sort((a, b) => (a.to === b.to ? (a.id < b.id ? -1 : 1) : a.to < b.to ? -1 : 1));
  return out;
}

/**
 * Dijkstra with a binary heap and lazy deletion, recording every step.
 * With `allowNegative`, negative weights are accepted so that its failure can be shown:
 * an improvement towards an already settled vertex is recorded as `blocked-settled` and ignored,
 * exactly as the algorithm does.
 */
export function traceDijkstra(
  graph: Graph,
  source: string,
  opts: { allowNegative?: boolean; stopAt?: string } = {},
): Trace {
  if (!opts.allowNegative) {
    const bad = graph.arcs.find((a) => a.weight < 0);
    if (bad)
      throw new Error(`Poids négatif sur ${bad.from} → ${bad.to} : Dijkstra ne s'applique pas.`);
  }
  const out = outgoing(graph);
  const dist: Record<string, number> = {};
  const prev: Record<string, Arc | undefined> = {};
  for (const n of graph.nodes) dist[n] = Infinity;
  dist[source] = 0;
  const settled: string[] = [];
  const done = new Set<string>();
  const counters = zero();
  const heap = new TracedHeap(counters);
  const steps: Step[] = [];
  const snap = (s: Omit<Step, "dist" | "prev" | "settled" | "heap" | "counters">) =>
    steps.push({
      ...s,
      dist: { ...dist },
      prev: { ...prev },
      settled: [...settled],
      heap: heap.items.map((e) => ({ ...e })),
      counters: { ...counters },
    });

  heap.push({ key: 0, node: source });
  snap({ kind: "init", node: source });

  while (heap.items.length > 0) {
    const top = heap.pop()!;
    if (done.has(top.node)) {
      counters.stale++;
      snap({ kind: "stale", node: top.node, before: top.key });
      continue;
    }
    done.add(top.node);
    settled.push(top.node);
    counters.extractions++;
    snap({ kind: "extract", node: top.node, after: top.key });
    if (opts.stopAt && top.node === opts.stopAt) break;
    for (const arc of out.get(top.node) ?? []) {
      counters.examined++;
      const candidate = top.key + arc.weight;
      const current = dist[arc.to] ?? Infinity;
      if (done.has(arc.to)) {
        // A settled vertex is never touched again. With a negative arc this may hide a better value.
        snap({ kind: "blocked-settled", node: arc.to, arc, before: current, after: candidate });
        continue;
      }
      if (candidate < current) {
        dist[arc.to] = candidate;
        prev[arc.to] = arc;
        counters.improved++;
        heap.push({ key: candidate, node: arc.to });
        snap({ kind: "relax", node: arc.to, arc, before: current, after: candidate });
      } else {
        snap({ kind: "no-improve", node: arc.to, arc, before: current, after: candidate });
      }
    }
  }
  snap({ kind: "finish" });
  return {
    algorithm: "dijkstra",
    source,
    steps,
    dist: { ...dist },
    prev: { ...prev },
    negativeCycle: null,
  };
}

/**
 * Bellman-Ford: at most V-1 passes over every arc (fixed order), early stop when a pass changes nothing,
 * then one more check pass. If an arc can still be relaxed, a negative cycle is reachable: it is found
 * by walking back V times along the predecessors (to land inside the cycle) and then around it.
 */
export function traceBellmanFord(graph: Graph, source: string): Trace {
  const arcs = [...graph.arcs].sort((a, b) =>
    a.from === b.from
      ? a.to === b.to
        ? a.id < b.id
          ? -1
          : 1
        : a.to < b.to
          ? -1
          : 1
      : a.from < b.from
        ? -1
        : 1,
  );
  const dist: Record<string, number> = {};
  const prev: Record<string, Arc | undefined> = {};
  for (const n of graph.nodes) dist[n] = Infinity;
  dist[source] = 0;
  const counters = zero();
  const steps: Step[] = [];
  const snap = (s: Omit<Step, "dist" | "prev" | "settled" | "heap" | "counters">) =>
    steps.push({
      ...s,
      dist: { ...dist },
      prev: { ...prev },
      settled: [],
      heap: [],
      counters: { ...counters },
    });

  snap({ kind: "init", node: source });
  const V = graph.nodes.length;
  for (let pass = 1; pass <= V - 1; pass++) {
    counters.passes = pass;
    snap({ kind: "pass-start", pass });
    let changed = false;
    for (const arc of arcs) {
      const du = dist[arc.from] ?? Infinity;
      if (!Number.isFinite(du)) continue; // unreachable tail: nothing to propagate (not counted)
      counters.examined++;
      const candidate = du + arc.weight;
      const current = dist[arc.to] ?? Infinity;
      if (candidate < current) {
        dist[arc.to] = candidate;
        prev[arc.to] = arc;
        counters.improved++;
        changed = true;
        snap({ kind: "relax", node: arc.to, arc, before: current, after: candidate, pass });
      } else {
        snap({ kind: "no-improve", node: arc.to, arc, before: current, after: candidate, pass });
      }
    }
    snap({ kind: "pass-end", pass });
    if (!changed) {
      snap({ kind: "early-stop", pass });
      return {
        algorithm: "bellman-ford",
        source,
        steps: finishBF(steps, snap, null),
        dist: { ...dist },
        prev: { ...prev },
        negativeCycle: null,
      };
    }
  }

  // Check pass (the V-th): any further improvement proves a negative cycle.
  snap({ kind: "check", pass: V });
  const witness = arcs.find(
    (a) => Number.isFinite(dist[a.from]!) && dist[a.from]! + a.weight < dist[a.to]!,
  );
  if (!witness)
    return {
      algorithm: "bellman-ford",
      source,
      steps: finishBF(steps, snap, null),
      dist: { ...dist },
      prev: { ...prev },
      negativeCycle: null,
    };

  prev[witness.to] = witness;
  let v = witness.to;
  for (let i = 0; i < V; i++) v = prev[v]!.from;
  const cycle = [v];
  for (let u = prev[v]!.from; u !== v; u = prev[u]!.from) cycle.push(u);
  cycle.reverse();
  return {
    algorithm: "bellman-ford",
    source,
    steps: finishBF(steps, snap, cycle),
    dist: { ...dist },
    prev: { ...prev },
    negativeCycle: cycle,
  };
}

function finishBF(
  steps: Step[],
  snap: (s: Omit<Step, "dist" | "prev" | "settled" | "heap" | "counters">) => void,
  cycle: string[] | null,
) {
  if (cycle) snap({ kind: "cycle", cycle });
  else snap({ kind: "no-cycle" });
  return steps;
}

/** Path from the trace's source to `target`, following predecessors (null if unreachable or caught in a cycle). */
export function tracePath(
  trace: Trace,
  target: string,
): { nodes: string[]; arcs: Arc[]; cost: number } | null {
  const cost = trace.dist[target];
  if (cost === undefined || !Number.isFinite(cost)) return null;
  const nodes = [target];
  const arcs: Arc[] = [];
  const seen = new Set([target]);
  let current = target;
  while (current !== trace.source) {
    const arc = trace.prev[current];
    if (!arc || seen.has(arc.from)) return null;
    arcs.unshift(arc);
    nodes.unshift(arc.from);
    seen.add(arc.from);
    current = arc.from;
  }
  return { nodes, arcs, cost };
}

/** Theoretical bounds shown next to the measured counters. */
export const bounds = (V: number, E: number) => ({
  dijkstraHeap: Math.round((V + E) * Math.log2(Math.max(V, 2))),
  dijkstraArray: V * V,
  bellmanFord: V * E,
});

/**
 * The last part of the lecture: the path is read by following π back from the target, one arc
 * at a time, then put back in travel order. Appended to a finished trace; nothing is recomputed.
 * Returns the steps unchanged when the target is unreachable or a negative cycle was found.
 */
export function withBacktrack(trace: Trace, target: string): Step[] {
  const last = trace.steps[trace.steps.length - 1];
  if (!last || trace.negativeCycle || !Number.isFinite(trace.dist[target] ?? Infinity))
    return trace.steps;
  const extra: Step[] = [];
  const arcs: string[] = [];
  let u = target;
  const seen = new Set<string>();
  while (u !== trace.source) {
    const arc = trace.prev[u];
    if (!arc || seen.has(u)) return trace.steps;
    seen.add(u);
    arcs.unshift(arc.id);
    extra.push({ ...last, kind: "backtrack", node: u, arc, pathArcs: [...arcs] });
    u = arc.from;
  }
  const { arc: _arc, ...rest } = last;
  void _arc;
  extra.push({ ...rest, kind: "route", node: target, pathArcs: [...arcs] });
  return [...trace.steps, ...extra];
}
