import { createFileRoute } from "@tanstack/react-router";

import { CartePage } from "@/components/carte/CartePage";

const TITLE = "Carte logistique — SAMA-TRADE";
const DESCRIPTION =
  "Routes réelles du Sénégal, ports, entrepôts, centres de distribution et camions : comparez les itinéraires Dakar → Kaolack calculés par Dijkstra.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CartePage,
});
