import { createFileRoute } from "@tanstack/react-router";

import { AlgoPage } from "@/components/algo/AlgoPage";

const TITLE = "Voir l'algorithme · SAMA-TRADE";
const DESCRIPTION =
  "Dijkstra et Bellman-Ford animés pas à pas sur le réseau routier du Sénégal : tas binaire, tableau d[u] et π[u], poids négatifs et cycle négatif.";

export const Route = createFileRoute("/algorithme")({
  head: () => ({ meta: [{ title: TITLE }, { name: "description", content: DESCRIPTION }] }),
  component: AlgoPage,
});
