import { describe, expect, it } from "vitest";

import { FREIGHT_OFFER, RETURN_TRIP, VEHICLES } from "@/data/network";
import { dijkstra, kShortestPaths, pathTo, type Graph } from "@/lib/dijkstra";
import { buildGraph, decisionAt } from "@/lib/routing";
import { traceBellmanFord, traceDijkstra, tracePath } from "@/lib/trace";

const truck = VEHICLES.find((v) => v.id === "CAM-01")!;
const arc = (from: string, to: string, weight: number) => ({
  id: `${from}>${to}`,
  from,
  to,
  weight,
  edgeId: `${from}${to}`,
});

// The two graphs of the assignment (Projet 6), as drawn in the PDF.
const graphA: Graph = {
  nodes: ["a", "b", "c", "d", "e", "f", "g"],
  arcs: [
    arc("a", "b", 5),
    arc("a", "c", 2),
    arc("a", "d", 6),
    arc("b", "c", 2),
    arc("b", "e", 5),
    arc("c", "e", 9),
    arc("c", "f", 6),
    arc("c", "d", 3),
    arc("d", "f", 1),
    arc("f", "e", 1),
    arc("e", "g", 2),
    arc("f", "g", 6),
  ],
};
const graphB: Graph = {
  nodes: ["0", "1", "2", "3"],
  arcs: [
    arc("0", "1", 5),
    arc("0", "2", 7),
    arc("2", "1", -3),
    arc("1", "3", 1),
    arc("2", "3", -2),
  ],
};

describe("Traces sur les graphes du sujet", () => {
  it("graphe A : même ordre d'extraction qu'au tableau (égalité b/d tranchée par le nom)", () => {
    const t = traceDijkstra(graphA, "a");
    expect(t.steps.filter((s) => s.kind === "extract").map((s) => s.node)).toEqual([
      "a",
      "c",
      "b",
      "d",
      "f",
      "e",
      "g",
    ]);
    expect(t.dist).toEqual({ a: 0, b: 5, c: 2, d: 5, e: 7, f: 6, g: 9 });
    expect(tracePath(t, "g")?.nodes).toEqual(["a", "c", "d", "f", "e", "g"]);
  });

  it("graphe B : Dijkstra se trompe (1 = 5, 3 = 6), Bellman-Ford trouve 1 = 4, 3 = 5", () => {
    const d = traceDijkstra(graphB, "0", { allowNegative: true });
    expect(d.dist).toMatchObject({ "1": 5, "3": 6 });
    expect(
      d.steps.filter((s) => s.kind === "blocked-settled" && s.after! < s.before!).length,
    ).toBeGreaterThan(0);
    const bf = traceBellmanFord(graphB, "0");
    expect(bf.dist).toEqual({ "0": 0, "1": 4, "2": 7, "3": 5 });
    expect(bf.negativeCycle).toBeNull();
  });

  it("refuse les poids négatifs sans le mode démonstration", () => {
    expect(() => traceDijkstra(graphB, "0")).toThrow();
  });

  it("la trace Dijkstra donne le même résultat que le Dijkstra de l'application", () => {
    const g = buildGraph("cost", truck, []);
    const t = traceDijkstra(g, "dkr");
    const plain = dijkstra(g, "dkr");
    for (const n of g.nodes) expect(t.dist[n]).toBe(plain.dist.get(n));
  });
});

describe("Acte 3 : fret retour Diourbel → Fatick", () => {
  const run = (revenue: number) => {
    const g = buildGraph(
      "cost",
      truck,
      [],
      [{ from: FREIGHT_OFFER.from, to: FREIGHT_OFFER.to, revenue }],
    );
    const d = traceDijkstra(g, RETURN_TRIP.origin, { allowNegative: true });
    const bf = traceBellmanFord(g, RETURN_TRIP.origin);
    return {
      d,
      bf,
      dPath: tracePath(d, RETURN_TRIP.destination),
      bfPath: bf.negativeCycle ? null : tracePath(bf, RETURN_TRIP.destination),
    };
  };

  it("la recette ne baisse qu'un seul sens", () => {
    const g = buildGraph("cost", truck, [], [{ from: "dio", to: "fat", revenue: 42000 }]);
    expect(g.arcs.find((a) => a.from === "dio" && a.to === "fat")!.weight).toBe(23868 - 42000);
    expect(g.arcs.find((a) => a.from === "fat" && a.to === "dio")!.weight).toBe(23868);
  });

  it("zone 1 (recette 30 000) : les deux algorithmes sont d'accord", () => {
    const r = run(30000);
    expect(r.dPath!.cost).toBe(104900);
    expect(r.bfPath!.cost).toBe(104900);
  });

  it("zone 2 (recette 42 000) : Dijkstra rate le retour à 99 304 FCFA par Diourbel", () => {
    const r = run(42000);
    expect(r.dPath!.cost).toBe(104900);
    expect(r.bfPath!.cost).toBe(99304);
    expect(r.bfPath!.nodes).toEqual(["kao", "dio", "fat", "mbo", "dia", "rfq", "dkr"]);
    const ignored = r.d.steps.find((s) => s.kind === "blocked-settled" && s.after! < s.before!);
    expect(ignored?.arc?.from).toBe("dio");
    expect(ignored?.arc?.to).toBe("fat");
    expect(ignored?.after).toBe(16500);
    // Fatick was settled at 22 096 by the new motorway before Diourbel was extracted.
    expect(ignored?.before).toBe(22096);
  });

  it("seuils exacts : 36 404 et 47 736 FCFA", () => {
    expect(run(36404).bfPath!.cost).toBe(104900);
    expect(run(36405).bfPath!.cost).toBe(104899);
    expect(run(47736).bf.negativeCycle).toBeNull();
    expect(run(47737).bf.negativeCycle).not.toBeNull();
  });

  it("zone 3 (recette 48 000) : cycle négatif Diourbel ⇄ Fatick détecté", () => {
    const r = run(48000);
    expect([...r.bf.negativeCycle!].sort()).toEqual(["dio", "fat"]);
  });
});

describe("Multigraphe et navigation", () => {
  it("Yen distingue deux routes parallèles entre les mêmes villes", () => {
    const g: Graph = {
      nodes: ["A", "B"],
      arcs: [
        { id: "auto", from: "A", to: "B", weight: 5, edgeId: "auto" },
        { id: "nat", from: "A", to: "B", weight: 7, edgeId: "nat" },
      ],
    };
    expect(kShortestPaths(g, "A", "B", 3).map((p) => p.cost)).toEqual([5, 7]);
    expect(pathTo(dijkstra(g, "A"), "A", "B")!.arcs[0]!.edgeId).toBe("auto");
  });

  it("impasse en cours de route : le camion peut faire demi-tour", () => {
    // At Touba, every neighbour (Diourbel by two roads, Louga) has already been visited.
    const c = decisionAt({
      node: "tou",
      destination: "kao",
      visited: ["dkr", "dia", "thi", "dio", "lou"],
      criterion: "cost",
      vehicle: truck,
      active: [],
    });
    const open = c.filter((x) => x.total !== null);
    expect(open.length).toBeGreaterThan(0);
    expect(open.every((x) => x.backtrack)).toBe(true);
  });
});

describe("withBacktrack", () => {
  it("reads the path from the target back to the source, then gives it in travel order", async () => {
    const { withBacktrack } = await import("@/lib/trace");
    const { runBoth, ACTS } = await import("@/components/algo/scenario");
    const run = runBoth("aller", 0);
    const target = ACTS.aller.destination;
    const steps = withBacktrack(run.dijkstra, target);
    const extra = steps.slice(run.dijkstra.steps.length);
    const expected = run.dPath!.arcs.map((a) => a.id);
    // one step per arc, starting at the target, then the full route
    expect(extra.map((s) => s.kind)).toEqual([...expected.map(() => "backtrack"), "route"]);
    expect(extra[0]!.node).toBe(target);
    expect(extra[0]!.pathArcs).toEqual([expected[expected.length - 1]]);
    expect(extra[extra.length - 1]!.pathArcs).toEqual(expected);
  });

  it("adds nothing when a negative cycle was found", async () => {
    const { withBacktrack } = await import("@/lib/trace");
    const { runBoth, ACTS } = await import("@/components/algo/scenario");
    const run = runBoth("retour", 60000);
    expect(run.bellmanFord.negativeCycle).not.toBeNull();
    expect(withBacktrack(run.bellmanFord, ACTS.retour.destination)).toBe(run.bellmanFord.steps);
  });
});
