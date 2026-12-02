// Dijkstra with a binary min-heap, plus Yen's k-shortest loopless paths built on top of it.

export type Arc = { id: string; from: string; to: string; weight: number; edgeId: string };
export type Graph = { nodes: string[]; arcs: Arc[] };
export type Path = { nodes: string[]; arcs: Arc[]; cost: number };

export class NegativeWeightError extends Error {
  constructor(arc: Arc) {
    super(`Poids négatif refusé par Dijkstra sur l'arête ${arc.from} → ${arc.to} (${arc.weight}).`);
    this.name = "NegativeWeightError";
  }
}

type HeapItem = { key: number; node: string };

/** Smaller key first; equal keys are broken by vertex id so that every run is deterministic. */
const less = (a: HeapItem, b: HeapItem) => a.key < b.key || (a.key === b.key && a.node < b.node);

class BinaryMinHeap {
  private items: HeapItem[] = [];

  get size() {
    return this.items.length;
  }

  push(item: HeapItem) {
    const h = this.items;
    h.push(item);
    let i = h.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!less(h[i]!, h[parent]!)) break;
      [h[parent], h[i]] = [h[i]!, h[parent]!];
      i = parent;
    }
  }

  pop(): HeapItem | undefined {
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
        if (l < h.length && less(h[l]!, h[m]!)) m = l;
        if (r < h.length && less(h[r]!, h[m]!)) m = r;
        if (m === i) break;
        [h[m], h[i]] = [h[i]!, h[m]!];
        i = m;
      }
    }
    return top;
  }
}

export type DijkstraResult = {
  dist: Map<string, number>;
  prev: Map<string, Arc>;
  stats: { extractions: number; relaxations: number };
};

export function dijkstra(
  graph: Graph,
  source: string,
  blocked: { arcs?: Set<string>; nodes?: Set<string> } = {},
): DijkstraResult {
  const out = new Map<string, Arc[]>();
  for (const n of graph.nodes) out.set(n, []);
  for (const arc of graph.arcs) {
    if (arc.weight < 0) throw new NegativeWeightError(arc);
    out.get(arc.from)?.push(arc);
  }

  const dist = new Map<string, number>();
  for (const n of graph.nodes) dist.set(n, Infinity);
  dist.set(source, 0);
  const prev = new Map<string, Arc>();
  const done = new Set<string>();
  const stats = { extractions: 0, relaxations: 0 };

  const heap = new BinaryMinHeap();
  heap.push({ key: 0, node: source });

  while (heap.size > 0) {
    const top = heap.pop()!;
    if (done.has(top.node)) continue; // stale heap entry
    done.add(top.node);
    stats.extractions++;
    for (const arc of out.get(top.node) ?? []) {
      if (blocked.arcs?.has(arc.id) || blocked.nodes?.has(arc.to) || done.has(arc.to)) continue;
      const candidate = top.key + arc.weight;
      if (candidate < (dist.get(arc.to) ?? Infinity)) {
        dist.set(arc.to, candidate);
        prev.set(arc.to, arc);
        heap.push({ key: candidate, node: arc.to });
        stats.relaxations++;
      }
    }
  }
  return { dist, prev, stats };
}

export function pathTo(result: DijkstraResult, source: string, target: string): Path | null {
  const cost = result.dist.get(target);
  if (cost === undefined || !Number.isFinite(cost)) return null;
  const nodes = [target];
  const arcs: Arc[] = [];
  let current = target;
  while (current !== source) {
    const arc = result.prev.get(current);
    if (!arc) return null;
    arcs.unshift(arc);
    nodes.unshift(arc.from);
    current = arc.from;
  }
  return { nodes, arcs, cost };
}

const sameNodes = (a: string[], b: string[]) =>
  a.length === b.length && a.every((n, i) => n === b[i]);
/** Two paths are the same only if they use the same arcs: two parallel roads between the same cities are two paths. */
const sameArcs = (a: Arc[], b: Arc[]) =>
  a.length === b.length && a.every((arc, i) => arc.id === b[i]!.id);

/** Yen's algorithm: the k cheapest loopless paths, cheapest first. Each spur search is a Dijkstra run. */
export function kShortestPaths(graph: Graph, source: string, target: string, k: number): Path[] {
  const first = pathTo(dijkstra(graph, source), source, target);
  if (!first) return [];
  const found: Path[] = [first];
  const candidates: Path[] = [];

  while (found.length < k) {
    const last = found[found.length - 1]!;
    for (let j = 0; j < last.nodes.length - 1; j++) {
      const spurNode = last.nodes[j]!;
      const rootNodes = last.nodes.slice(0, j + 1);
      const rootArcs = last.arcs.slice(0, j);

      const blockedArcs = new Set<string>();
      for (const p of found) {
        const next = p.arcs[j];
        if (
          next &&
          sameNodes(p.nodes.slice(0, j + 1), rootNodes) &&
          sameArcs(p.arcs.slice(0, j), rootArcs)
        )
          blockedArcs.add(next.id);
      }
      const blockedNodes = new Set(rootNodes.slice(0, -1));

      const spur = pathTo(
        dijkstra(graph, spurNode, { arcs: blockedArcs, nodes: blockedNodes }),
        spurNode,
        target,
      );
      if (!spur) continue;
      const total: Path = {
        nodes: [...rootNodes.slice(0, -1), ...spur.nodes],
        arcs: [...rootArcs, ...spur.arcs],
        cost: rootArcs.reduce((s, a) => s + a.weight, 0) + spur.cost,
      };
      const known = [...found, ...candidates].some((p) => sameArcs(p.arcs, total.arcs));
      if (!known) candidates.push(total);
    }
    if (candidates.length === 0) break;
    candidates.sort((a, b) => a.cost - b.cost);
    found.push(candidates.shift()!);
  }
  return found;
}
