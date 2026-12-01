export type LayerKey = "port" | "entrepot" | "centre" | "entreprise" | "fournisseur" | "distributeur" | "vehicule" | "reseau";

export type Selection = { kind: "hub" | "entity" | "vehicle"; id: string };

export type EdgeDisplay = { closed: boolean; perturbed: boolean; label: string };

export type MapRoute = { nodes: string[]; edgeIds: string[] };

/** Live navigation: the planned path, how far the truck is, and the ways out of the current vertex. */
export type MapNav = {
  nodes: string[];
  edgeIds: string[];
  doneLegs: number;
  /** Progress (0..1) on the leg after the done ones. */
  t: number;
  deciding: boolean;
  candidates: { edgeId: string; chosen: boolean; label: string }[];
  follow: boolean;
  label: string;
  viewKey: string;
};

export type LogisticsMapProps = {
  layers: Record<LayerKey, boolean>;
  edges: Record<string, EdgeDisplay>;
  routes: MapRoute[];
  selectedRoute: number;
  origin: string;
  destination: string;
  selected: Selection | null;
  onSelect: (selection: Selection) => void;
  onPickRoute: (index: number) => void;
  nav: MapNav | null;
  onPickCandidate: (edgeId: string) => void;
};
