import { describe, expect, it } from "vitest";

import { EDGES, VEHICLES } from "@/data/network";
import { dijkstra, kShortestPaths, NegativeWeightError, pathTo, type Graph } from "@/lib/dijkstra";
import { computeRoutes, decisionAt, edgeMetrics, eligibleVehicles } from "@/lib/routing";

const arc = (from: string, to: string, weight: number) => ({
  id: `${from}>${to}`,
  from,
  to,
  weight,
  edgeId: `${from}-${to}`,
});
const truck = VEHICLES.find((v) => v.id === "CAM-01")!;

describe("Dijkstra", () => {
  const graph: Graph = {
    nodes: ["A", "B", "C", "D"],
    arcs: [
      arc("A", "B", 4),
      arc("A", "C", 1),
      arc("C", "B", 2),
      arc("B", "D", 5),
      arc("C", "D", 9),
    ],
  };

  it("finds the minimal-cost path", () => {
    const path = pathTo(dijkstra(graph, "A"), "A", "D");
    expect(path?.nodes).toEqual(["A", "C", "B", "D"]);
    expect(path?.cost).toBe(8);
  });

  it("refuses a graph with a negative weight", () => {
    const bad: Graph = { nodes: ["A", "B"], arcs: [arc("A", "B", -3)] };
    expect(() => dijkstra(bad, "A")).toThrow(NegativeWeightError);
  });

  it("lists alternative paths from cheapest to most expensive", () => {
    const paths = kShortestPaths(graph, "A", "D", 3);
    expect(paths.map((p) => p.cost)).toEqual([8, 9, 10]);
  });
});

describe("Itinéraires Dakar → Kaolack", () => {
  const base = { origin: "dkr", destination: "kao", criterion: "cost" as const, vehicle: truck };

  it("totals each route as transport plus tolls", () => {
    const [best] = computeRoutes({ ...base, active: [] });
    // On cost, the free national roads win until Mbour, then the new motorway (shorter) wins.
    expect(best!.edgeIds).toEqual(["dkr-rfq", "rfq-dia", "dia-mbo-n1", "mbo-fat-a", "fat-kao-a"]);
    expect(best!.cost).toBe(
      Math.round(24 * 520) +
        Math.round(13 * 520) +
        Math.round(58 * 520) +
        Math.round(60.2 * 520) +
        2100 +
        Math.round(39.8 * 520) +
        1400,
    );
  });

  it("chooses different roads between the same cities depending on the criterion", () => {
    const [byTime] = computeRoutes({ ...base, criterion: "duration", active: [] });
    expect(byTime!.edgeIds).toEqual(["dkr-dia", "dia-mbo", "mbo-fat-a", "fat-kao-a"]);
  });

  it("leaves Dakar by the motorway when the national road is jammed", () => {
    const [best] = computeRoutes({ ...base, active: ["p-bouchon"] });
    expect(best!.edgeIds[0]).toBe("dkr-dia");
  });

  it("recomputes the best route when roadworks raise a cost", () => {
    const [best] = computeRoutes({ ...base, active: ["p-travaux"] });
    expect(best!.edgeIds).not.toContain("fat-kao-a");
    expect(best!.edgeIds).toContain("fat-kao");
  });

  it("never routes through a closed road", () => {
    const routes = computeRoutes({ ...base, active: ["p-ferme"] });
    expect(routes.length).toBeGreaterThan(0);
    for (const r of routes) expect(r.edgeIds).not.toContain("mbo-fat-a");
  });

  it("keeps every road weight non-negative under all perturbations", () => {
    const all = ["p-travaux", "p-bouchon", "p-ferme", "p-peage"];
    for (const e of EDGES) expect(edgeMetrics(e, truck, all).cost).toBeGreaterThanOrEqual(0);
  });

  it("proposes only available vehicles with enough capacity, cheapest first", () => {
    expect(eligibleVehicles(VEHICLES, 9.5).map((v) => v.id)).toEqual([
      "CAM-01",
      "CAM-02",
      "CAM-07",
    ]);
  });
});

describe("Décision à chaque sommet", () => {
  const base = { destination: "kao", criterion: "cost" as const, vehicle: truck };

  it("totals each way out as the segment plus Dijkstra's remaining cost, cheapest first", () => {
    const [best] = computeRoutes({ origin: "dkr", ...base, active: [] });
    const done = best!.legs[0]!.cost + best!.legs[1]!.cost;
    const options = decisionAt({ node: "dia", visited: ["dkr", "rfq"], ...base, active: [] });
    // Two roads lead to Mbour: they are two distinct ways out.
    expect(options.map((o) => o.edgeId)).toEqual(["dia-mbo-n1", "dia-mbo", "dia-thi"]);
    expect(options[0]!.total).toBe(best!.cost - done);
    expect(options[0]!.total).toBe(options[0]!.weight + options[0]!.remaining!);
    expect(options[0]!.nodes).toEqual(["mbo", "fat", "kao"]);
  });

  it("never proposes a vertex already visited", () => {
    const options = decisionAt({ node: "mbo", visited: ["dkr", "dia"], ...base, active: [] });
    expect(options.map((o) => o.to).sort()).toEqual(["fat", "fat", "thi"]);
    for (const o of options) expect(o.nodes).not.toContain("dia");
  });

  it("gives a closed road no total, so it cannot be chosen", () => {
    const options = decisionAt({
      node: "mbo",
      visited: ["dkr", "dia"],
      ...base,
      active: ["p-ferme"],
    });
    expect(options.find((o) => o.edgeId === "mbo-fat-a")!.total).toBeNull();
    expect(options[0]!.edgeId).toBe("mbo-fat");
  });
});
