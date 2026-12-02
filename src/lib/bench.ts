// Complexity bench: the three algorithms of the course on random graphs, counting elementary operations
// (key comparisons and arc examinations) instead of milliseconds, which depend on the machine.

export type BenchGraph = {
  V: number;
  from: Int32Array;
  to: Int32Array;
  w: Float64Array;
  adjStart: Int32Array;
  adj: Int32Array;
};

/** Small, fast, seedable PRNG (mulberry32): the same seed always gives the same graphs. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random directed graph with E arcs, weights 1..100, every vertex reachable from 0 (a random spanning path first). */
export function randomGraph(V: number, E: number, seed: number): BenchGraph {
  const r = rng(seed);
  const from = new Int32Array(E);
  const to = new Int32Array(E);
  const w = new Float64Array(E);
  const perm = Array.from({ length: V }, (_, i) => i);
  for (let i = V - 1; i > 1; i--) {
    const j = 1 + Math.floor(r() * i);
    [perm[i], perm[j]] = [perm[j]!, perm[i]!];
  }
  let k = 0;
  for (let i = 0; i < V - 1 && k < E; i++, k++) {
    from[k] = perm[i]!;
    to[k] = perm[i + 1]!;
    w[k] = 1 + Math.floor(r() * 100);
  }
  for (; k < E; k++) {
    from[k] = Math.floor(r() * V);
    let t = Math.floor(r() * V);
    if (t === from[k]) t = (t + 1) % V;
    to[k] = t;
    w[k] = 1 + Math.floor(r() * 100);
  }
  return withAdjacency(V, from, to, w);
}

/**
 * Worst case for the heap: complete DAG i → j (i < j) with w(i, j) = 2j − 1 − 2i.
 * Vertices are extracted in the order 0, 1, 2, … and every arc lowers the distance of its head
 * (via i the candidate for j is 2j − 1 − i, decreasing in i), so every arc costs a push: E log E work.
 */
export function worstCaseGraph(V: number, seed = 1): BenchGraph {
  const E = (V * (V - 1)) / 2;
  const from = new Int32Array(E);
  const to = new Int32Array(E);
  const w = new Float64Array(E);
  let k = 0;
  for (let i = 0; i < V; i++)
    for (let j = i + 1; j < V; j++) {
      from[k] = i;
      to[k] = j;
      w[k] = 2 * j - 1 - 2 * i;
      k++;
    }
  // Shuffle the arc list so Bellman-Ford does not get the topological order (its best case) for free.
  const r = rng(seed);
  for (let i = E - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [from[i], from[j]] = [from[j]!, from[i]!];
    [to[i], to[j]] = [to[j]!, to[i]!];
    [w[i], w[j]] = [w[j]!, w[i]!];
  }
  return withAdjacency(V, from, to, w);
}

function withAdjacency(V: number, from: Int32Array, to: Int32Array, w: Float64Array): BenchGraph {
  const E = from.length;
  const deg = new Int32Array(V + 1);
  for (let i = 0; i < E; i++) deg[from[i]! + 1]!++;
  for (let i = 0; i < V; i++) deg[i + 1]! += deg[i]!;
  const fill = deg.slice(0, V);
  const adj = new Int32Array(E);
  for (let i = 0; i < E; i++) adj[fill[from[i]!]!++] = i;
  return { V, from, to, w, adjStart: deg, adj };
}

/** Dijkstra with a binary heap (lazy deletion). Operations = heap comparisons + arcs examined. */
export function dijkstraHeapOps(g: BenchGraph, s = 0) {
  let ops = 0;
  const dist = new Float64Array(g.V).fill(Infinity);
  const done = new Uint8Array(g.V);
  const keys: number[] = [];
  const nodes: number[] = [];
  const push = (k: number, n: number) => {
    keys.push(k);
    nodes.push(n);
    let i = keys.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      ops++;
      if (keys[p]! <= keys[i]!) break;
      [keys[p], keys[i]] = [keys[i]!, keys[p]!];
      [nodes[p], nodes[i]] = [nodes[i]!, nodes[p]!];
      i = p;
    }
  };
  const pop = () => {
    const k = keys[0]!;
    const n = nodes[0]!;
    const lk = keys.pop()!;
    const ln = nodes.pop()!;
    if (keys.length) {
      keys[0] = lk;
      nodes[0] = ln;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < keys.length) {
          ops++;
          if (keys[l]! < keys[m]!) m = l;
        }
        if (r < keys.length) {
          ops++;
          if (keys[r]! < keys[m]!) m = r;
        }
        if (m === i) break;
        [keys[m], keys[i]] = [keys[i]!, keys[m]!];
        [nodes[m], nodes[i]] = [nodes[i]!, nodes[m]!];
        i = m;
      }
    }
    return [k, n] as const;
  };
  dist[s] = 0;
  push(0, s);
  while (keys.length) {
    const [d, u] = pop();
    if (done[u]) continue;
    done[u] = 1;
    for (let p = g.adjStart[u]!; p < g.adjStart[u + 1]!; p++) {
      const e = g.adj[p]!;
      ops++;
      const v = g.to[e]!;
      const nd = d + g.w[e]!;
      if (!done[v] && nd < dist[v]!) {
        dist[v] = nd;
        push(nd, v);
      }
    }
  }
  return { ops, dist };
}

/** Dijkstra with a plain array (the O(V²) version of the course): a full scan for the minimum at each step. */
export function dijkstraArrayOps(g: BenchGraph, s = 0) {
  let ops = 0;
  const dist = new Float64Array(g.V).fill(Infinity);
  const done = new Uint8Array(g.V);
  dist[s] = 0;
  for (let it = 0; it < g.V; it++) {
    let u = -1;
    for (let i = 0; i < g.V; i++) {
      ops++;
      if (!done[i] && (u < 0 || dist[i]! < dist[u]!)) u = i;
    }
    if (u < 0 || !Number.isFinite(dist[u]!)) break;
    done[u] = 1;
    for (let p = g.adjStart[u]!; p < g.adjStart[u + 1]!; p++) {
      const e = g.adj[p]!;
      ops++;
      const v = g.to[e]!;
      if (dist[u]! + g.w[e]! < dist[v]!) dist[v] = dist[u]! + g.w[e]!;
    }
  }
  return { ops, dist };
}

/** Bellman-Ford with early stop. Operations = arcs examined. Also reports the number of passes. */
export function bellmanFordOps(g: BenchGraph, s = 0) {
  let ops = 0;
  let passes = 0;
  const dist = new Float64Array(g.V).fill(Infinity);
  dist[s] = 0;
  const E = g.from.length;
  for (let pass = 1; pass < g.V; pass++) {
    passes = pass;
    let changed = false;
    for (let e = 0; e < E; e++) {
      ops++;
      const du = dist[g.from[e]!]!;
      if (du + g.w[e]! < dist[g.to[e]!]!) {
        dist[g.to[e]!] = du + g.w[e]!;
        changed = true;
      }
    }
    if (!changed) break;
  }
  return { ops, dist, passes };
}

export type Density = "sparse" | "dense" | "worst";
export const DENSITY: Record<
  Density,
  { name: string; label: string; E: (V: number) => number; sizes: number[] }
> = {
  sparse: {
    name: "Clairsemé",
    label: "Graphe aléatoire clairsemé, E ≈ 3V, comme un réseau routier",
    E: (V) => 3 * V,
    sizes: [100, 200, 400, 800, 1600, 3200, 6400],
  },
  dense: {
    name: "Dense",
    label: "Graphe aléatoire dense, E ≈ V²/4",
    E: (V) => Math.floor((V * V) / 4),
    sizes: [50, 100, 200, 300, 400, 600, 800],
  },
  worst: {
    name: "Pire cas du tas",
    label:
      "Graphe construit pour que chaque arc améliore une distance : E = V(V − 1)/2 insertions dans le tas",
    E: (V) => (V * (V - 1)) / 2,
    sizes: [50, 100, 200, 300, 400, 500, 600],
  },
};

export type BenchRow = {
  V: number;
  E: number;
  heap: number;
  array: number;
  bf: number;
  bfPasses: number;
  agree: boolean;
};

export function benchOne(
  V: number,
  E: number,
  seed: number,
  density: Density = "sparse",
): BenchRow {
  const g = density === "worst" ? worstCaseGraph(V, seed + V) : randomGraph(V, E, seed + V);
  const h = dijkstraHeapOps(g);
  const a = dijkstraArrayOps(g);
  const b = bellmanFordOps(g);
  let agree = true;
  for (let i = 0; i < V; i++) if (h.dist[i] !== a.dist[i] || h.dist[i] !== b.dist[i]) agree = false;
  return { V, E, heap: h.ops, array: a.ops, bf: b.ops, bfPasses: b.passes, agree };
}
