import { describe, expect, it } from "vitest";

import { benchOne, DENSITY } from "@/lib/bench";

describe("Banc de complexité", () => {
  it("les trois algorithmes trouvent les mêmes distances", () => {
    for (const V of [50, 200]) {
      expect(benchOne(V, 3 * V, 7).agree).toBe(true);
      expect(benchOne(V, (V * V) / 4, 7, "dense").agree).toBe(true);
      expect(benchOne(V, 0, 7, "worst").agree).toBe(true);
    }
  });
  it("clairsemé : le tas gagne ; pire cas : le tableau passe devant", () => {
    const t0 = performance.now();
    const sparse = DENSITY.sparse.sizes.map((V) => benchOne(V, DENSITY.sparse.E(V), 2026));
    const dense = DENSITY.worst.sizes.map((V) => benchOne(V, DENSITY.worst.E(V), 2026, "worst"));
    console.log("durée", Math.round(performance.now() - t0), "ms");
    console.table(
      dense.map((r) => ({ V: r.V, heap: r.heap, array: r.array, bf: r.bf, passes: r.bfPasses })),
    );
    expect(sparse.at(-1)!.heap).toBeLessThan(sparse.at(-1)!.array);
    expect(dense.some((r) => r.array < r.heap)).toBe(true);
  });
});
