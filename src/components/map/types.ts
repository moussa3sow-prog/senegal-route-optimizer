export type LayerKey = "port" | "entrepot" | "centre" | "entreprise" | "fournisseur" | "distributeur" | "vehicule" | "reseau";

export type Selection = { kind: "hub" | "entity" | "vehicle"; id: string };

export type EdgeDisplay = { closed: boolean; perturbed: boolean; label: string };

export type MapRoute = { nodes: string[]; edgeIds: string[] };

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
  truck: { progress: number; label: string } | null;
};
