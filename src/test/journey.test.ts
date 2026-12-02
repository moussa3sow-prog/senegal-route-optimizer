import { describe, expect, it } from "vitest";

import { buildScenario, clock, DEPART } from "@/components/algo/journey";

describe("Acte 2 : l'imprévu", () => {
  const sc = buildScenario();

  it("le plan initial (durée) prend les autoroutes jusqu'à Kaolack", () => {
    expect(sc.plan0.edgeIds).toEqual(["dkr-dia", "dia-mbo", "mbo-fat-a", "fat-kao-a"]);
    expect(clock(sc.original.arrival)).toBe("09 h 26");
  });

  it("l'accident bloque la dernière autoroute ; la décision se prend à Fatick", () => {
    expect(sc.incident.edgeId).toBe("fat-kao-a");
    expect(sc.decision.node).toBe("fat");
    expect(sc.incident.announceAt).toBeLessThan(sc.decision.at);
    expect(clock(sc.decision.at)).toBe("08 h 57");
  });

  it("Dijkstra relancé à Fatick prend la N1 : arrivée 09 h 56 au lieu de 11 h 29", () => {
    expect(sc.plan1.edgeIds.at(-1)).toBe("fat-kao");
    expect(clock(sc.real.arrival)).toBe("09 h 56");
    expect(clock(sc.ghost.arrival)).toBe("11 h 29");
    expect(sc.ghost.arrival - sc.real.arrival).toBe(93);
  });

  it("le recalcul est un vrai Dijkstra sur un graphe où l'autoroute bloquée pèse attente + trajet", () => {
    const blocked = sc.graph1.arcs.find((a) => a.edgeId === "fat-kao-a" && a.from === "fat")!;
    expect(blocked.weight).toBe(sc.decision.wait + sc.incident.travel);
    expect(sc.trace1.steps.filter((s) => s.kind === "extract")[0]!.node).toBe("fat");
    expect(sc.real.arrival - DEPART).toBeLessThan(sc.ghost.arrival - DEPART);
  });
});
