import { createFileRoute } from "@tanstack/react-router";

import { BenchPage } from "@/components/bench/BenchPage";

const TITLE = "Complexité mesurée · SAMA-TRADE";
const DESCRIPTION =
  "Banc d'essai : Dijkstra avec tas, Dijkstra avec tableau et Bellman-Ford sur des graphes aléatoires, opérations comptées et bornes théoriques.";

export const Route = createFileRoute("/complexite")({
  head: () => ({ meta: [{ title: TITLE }, { name: "description", content: DESCRIPTION }] }),
  component: BenchPage,
});
