// Demonstration data for SAMA-TRADE. Sites, companies, vehicles, tolls and rates are fictitious.
// Road distances and base durations come from OpenStreetMap road data (see road-geometries.json).

export type HubKind = "port" | "entrepot" | "centre";
export type EntityKind = "entreprise" | "fournisseur" | "distributeur";

export type Hub = {
  id: string;
  kind: HubKind;
  name: string;
  city: string;
  address: string;
  description: string;
  status: string;
  capacity: string;
  stock: string;
  lat: number;
  lng: number;
};

export type Entity = {
  id: string;
  kind: EntityKind;
  name: string;
  city: string;
  address: string;
  description: string;
  status: string;
  hubId: string;
  lat: number;
  lng: number;
};

/**
 * A road between two hubs. Several roads may link the same two hubs (motorway and national road):
 * the graph is a multigraph and every algorithm identifies a road by its id, never by its two cities.
 * `schematic`: the drawn line follows the parallel road until the real trace is fetched (scripts/fetch-geometries.mjs);
 * km, minutes and toll of those roads are estimates documented in `source`.
 */
export type RoadEdge = { id: string; a: string; b: string; road: string; km: number; minutes: number; toll: number; schematic?: boolean; source?: string };

export type VehicleStatus = "Disponible" | "En chargement" | "En livraison" | "En pause" | "Indisponible";

export type Vehicle = {
  id: string;
  plate: string;
  type: string;
  capacityT: number;
  ratePerKm: number;
  status: VehicleStatus;
  hubId: string;
  lat: number;
  lng: number;
};

export type PerturbationKind = "Embouteillage" | "Travaux" | "Route fermée" | "Hausse du péage";

export type Perturbation = {
  id: string;
  kind: PerturbationKind;
  edgeId: string;
  detail: string;
  costFactor: number;
  timeFactor: number;
  tollExtra: number;
  closed: boolean;
};

export const HUB_KIND_LABEL: Record<HubKind, string> = {
  port: "Port",
  entrepot: "Entrepôt",
  centre: "Centre de distribution",
};

export const ENTITY_KIND_LABEL: Record<EntityKind, string> = {
  entreprise: "Entreprise",
  fournisseur: "Fournisseur",
  distributeur: "Distributeur",
};

export const HUBS: Hub[] = [
  { id: "dkr", kind: "port", name: "Port de Dakar", city: "Dakar", address: "Môle 8, zone portuaire (adresse fictive)", description: "Point d'entrée des marchandises importées, terminal à conteneurs.", status: "Opérationnel", capacity: "18 000 conteneurs", stock: "71 % occupé", lat: 14.683, lng: -17.429 },
  { id: "dia", kind: "centre", name: "Plateforme logistique de Diamniadio", city: "Diamniadio", address: "Lot 14, pôle urbain (adresse fictive)", description: "Centre d'éclatement entre Dakar, la Petite-Côte et l'intérieur.", status: "Opérationnel", capacity: "9 500 palettes", stock: "58 % occupé", lat: 14.7255, lng: -17.189 },
  { id: "thi", kind: "entrepot", name: "Entrepôt Thiès Rail", city: "Thiès", address: "Avenue de la Gare, parcelle 22 (adresse fictive)", description: "Entrepôt de transit vers le nord et le centre du pays.", status: "Opérationnel", capacity: "6 200 palettes", stock: "64 % occupé", lat: 14.783, lng: -16.925 },
  { id: "mbo", kind: "entrepot", name: "Dépôt Petite-Côte", city: "Mbour", address: "Route nationale 1, km 82 (adresse fictive)", description: "Dépôt de produits frais et de denrées alimentaires.", status: "Opérationnel", capacity: "3 800 palettes", stock: "49 % occupé", lat: 14.419, lng: -16.96 },
  { id: "fat", kind: "centre", name: "Relais du Sine", city: "Fatick", address: "Quartier Escale, îlot 5 (adresse fictive)", description: "Centre de distribution régional du Sine.", status: "Opérationnel", capacity: "2 400 palettes", stock: "37 % occupé", lat: 14.336, lng: -16.406 },
  { id: "dio", kind: "centre", name: "Centre de distribution du Baol", city: "Diourbel", address: "Zone artisanale, lot 9 (adresse fictive)", description: "Centre de distribution pour le bassin arachidier.", status: "Opérationnel", capacity: "3 100 palettes", stock: "55 % occupé", lat: 14.656, lng: -16.233 },
  { id: "kao", kind: "entrepot", name: "Entrepôt Saloum Stock", city: "Kaolack", address: "Zone industrielle de Kahone, hangar 3 (adresse fictive)", description: "Entrepôt de destination, carrefour vers l'est et le sud.", status: "Opérationnel", capacity: "7 000 palettes", stock: "42 % occupé", lat: 14.152, lng: -16.076 },
  { id: "tou", kind: "centre", name: "Plateforme de Touba", city: "Touba", address: "Route de Mbacké, lot 31 (adresse fictive)", description: "Centre de distribution pour les marchés du centre.", status: "Opérationnel", capacity: "5 600 palettes", stock: "68 % occupé", lat: 14.865, lng: -15.883 },
  { id: "lou", kind: "entrepot", name: "Entrepôt du Ndiambour", city: "Louga", address: "Quartier Montagne, parcelle 7 (adresse fictive)", description: "Entrepôt relais sur l'axe nord.", status: "Opérationnel", capacity: "2 900 palettes", stock: "33 % occupé", lat: 15.617, lng: -16.224 },
  { id: "stl", kind: "entrepot", name: "Entrepôt du Fleuve", city: "Saint-Louis", address: "Sor, route de Khor (adresse fictive)", description: "Entrepôt desservant la vallée du fleuve.", status: "Opérationnel", capacity: "3 300 palettes", stock: "51 % occupé", lat: 16.025, lng: -16.48 },
  { id: "tam", kind: "centre", name: "Plateforme de l'Est", city: "Tambacounda", address: "Quartier Dépôt, lot 12 (adresse fictive)", description: "Centre de distribution pour l'est du pays.", status: "Opérationnel", capacity: "4 100 palettes", stock: "46 % occupé", lat: 13.77, lng: -13.67 },
  { id: "zig", kind: "port", name: "Port de Ziguinchor", city: "Ziguinchor", address: "Quai du fleuve Casamance (adresse fictive)", description: "Port secondaire desservant la Casamance.", status: "Opérationnel", capacity: "2 000 conteneurs", stock: "39 % occupé", lat: 12.575, lng: -16.265 },
  { id: "rfq", kind: "centre", name: "Relais de Rufisque", city: "Rufisque", address: "Route nationale 1, sortie est (adresse fictive)", description: "Passage obligé de la RN1 : gratuite mais encombrée, l'alternative à l'autoroute à péage.", status: "Opérationnel", capacity: "1 200 palettes", stock: "44 % occupé", lat: 14.716, lng: -17.273 },
];

export const EDGES: RoadEdge[] = [
  { id: "dkr-dia", a: "dkr", b: "dia", road: "Autoroute de l'Avenir", km: 36.9, minutes: 36, toll: 3000 },
  { id: "dia-thi", a: "dia", b: "thi", road: "N2", km: 32.0, minutes: 32, toll: 1500 },
  { id: "dia-mbo", a: "dia", b: "mbo", road: "Autoroute AIBD–Mbour", km: 55.8, minutes: 44, toll: 2500 },
  { id: "thi-mbo", a: "thi", b: "mbo", road: "Route de Sindia", km: 56.1, minutes: 43, toll: 0 },
  { id: "thi-dio", a: "thi", b: "dio", road: "N3", km: 87.9, minutes: 71, toll: 0 },
  { id: "mbo-fat", a: "mbo", b: "fat", road: "N1", km: 68.2, minutes: 50, toll: 0 },
  { id: "fat-kao", a: "fat", b: "kao", road: "N1", km: 45.0, minutes: 45, toll: 0 },
  { id: "fat-dio", a: "fat", b: "dio", road: "Route de Bambey", km: 45.9, minutes: 45, toll: 0 },
  { id: "dio-kao", a: "dio", b: "kao", road: "Route de Gossas", km: 66.6, minutes: 86, toll: 0 },
  { id: "dio-tou", a: "dio", b: "tou", road: "N3", km: 47.0, minutes: 40, toll: 0 },
  { id: "thi-lou", a: "thi", b: "lou", road: "N2", km: 123.4, minutes: 107, toll: 0 },
  { id: "tou-lou", a: "tou", b: "lou", road: "Route de Dahra", km: 105.0, minutes: 91, toll: 0 },
  { id: "lou-stl", a: "lou", b: "stl", road: "N2", km: 71.1, minutes: 63, toll: 0 },
  { id: "kao-tam", a: "kao", b: "tam", road: "N1", km: 276.4, minutes: 238, toll: 0 },
  { id: "kao-zig", a: "kao", b: "zig", road: "N4 (Transgambienne)", km: 254.4, minutes: 235, toll: 0 },
  // Réseau 2026 : routes parallèles (autoroute à péage ou nationale gratuite).
  { id: "dkr-rfq", a: "dkr", b: "rfq", road: "N1 (par Thiaroye)", km: 24.0, minutes: 50, toll: 0, schematic: true, source: "Estimation : RN1 urbaine, gratuite et encombrée" },
  { id: "rfq-dia", a: "rfq", b: "dia", road: "N1", km: 13.0, minutes: 20, toll: 0, schematic: true, source: "Estimation" },
  { id: "dia-mbo-n1", a: "dia", b: "mbo", road: "N1 (par Sindia)", km: 58.0, minutes: 68, toll: 0, schematic: true, source: "Estimation : nationale à travers les localités" },
  { id: "mbo-fat-a", a: "mbo", b: "fat", road: "Autoroute Mbour–Fatick–Kaolack", km: 60.2, minutes: 33, toll: 2100, schematic: true, source: "100 km au total (inaugurée le 22 août 2026), répartis au prorata de la N1 ; péage estimé à 35 FCFA/km" },
  { id: "fat-kao-a", a: "fat", b: "kao", road: "Autoroute Mbour–Fatick–Kaolack", km: 39.8, minutes: 22, toll: 1400, schematic: true, source: "Idem" },
  { id: "thi-dio-a", a: "thi", b: "dio", road: "Autoroute Ila Touba", km: 73.6, minutes: 40, toll: 1600, schematic: true, source: "113 km Thiès–Touba, répartis au prorata de la N3 ; péage moyen 22 FCFA/km (ADS)" },
  { id: "dio-tou-a", a: "dio", b: "tou", road: "Autoroute Ila Touba", km: 39.4, minutes: 22, toll: 900, schematic: true, source: "Idem" },
];

export const ENTITIES: Entity[] = [
  { id: "e1", kind: "entreprise", name: "Sine Négoce SARL", city: "Kaolack", address: "Marché central, allée 4 (adresse fictive)", description: "Grossiste en denrées alimentaires, client de la commande en cours.", status: "Client actif", hubId: "kao", lat: 14.165, lng: -16.06 },
  { id: "e2", kind: "entreprise", name: "Teranga Import-Export", city: "Dakar", address: "Plateau, rue 12 (adresse fictive)", description: "Importateur de riz et de produits de grande consommation.", status: "Actif", hubId: "dkr", lat: 14.693, lng: -17.448 },
  { id: "e3", kind: "entreprise", name: "Cayor Matériaux", city: "Thiès", address: "Cité Lamy, lot 40 (adresse fictive)", description: "Négoce de matériaux de construction.", status: "Actif", hubId: "thi", lat: 14.795, lng: -16.94 },
  { id: "e4", kind: "entreprise", name: "Baol Agro", city: "Diourbel", address: "Quartier Thierno Kandji (adresse fictive)", description: "Transformation et commerce d'arachide.", status: "Actif", hubId: "dio", lat: 14.665, lng: -16.245 },
  { id: "e5", kind: "entreprise", name: "Ndar Distribution", city: "Saint-Louis", address: "Sor, avenue principale (adresse fictive)", description: "Commerce général pour la vallée du fleuve.", status: "Actif", hubId: "stl", lat: 16.03, lng: -16.46 },
  { id: "f1", kind: "fournisseur", name: "Rizeries de l'Atlantique", city: "Dakar", address: "Zone franche, hangar 6 (adresse fictive)", description: "Riz brisé importé, sacs de 50 kg. Délai indicatif : 2 jours.", status: "Sous contrat", hubId: "dkr", lat: 14.745, lng: -17.4 },
  { id: "f2", kind: "fournisseur", name: "Huilerie du Cap", city: "Rufisque", address: "Route de Bargny (adresse fictive)", description: "Huile végétale et savon. Délai indicatif : 3 jours.", status: "Sous contrat", hubId: "dia", lat: 14.716, lng: -17.273 },
  { id: "f3", kind: "fournisseur", name: "Pêcheries de Mbour", city: "Mbour", address: "Quai de pêche, lot 2 (adresse fictive)", description: "Poisson frais et transformé, chaîne du froid.", status: "Sous contrat", hubId: "mbo", lat: 14.435, lng: -16.945 },
  { id: "f4", kind: "fournisseur", name: "Sucres du Fleuve", city: "Saint-Louis", address: "Route de Richard-Toll (adresse fictive)", description: "Sucre en poudre et en morceaux. Délai indicatif : 4 jours.", status: "Sous contrat", hubId: "stl", lat: 16.045, lng: -16.45 },
  { id: "f5", kind: "fournisseur", name: "Ciments du Plateau", city: "Thiès", address: "Route de Pout (adresse fictive)", description: "Ciment en sacs et en vrac.", status: "En négociation", hubId: "thi", lat: 14.77, lng: -16.91 },
  { id: "d1", kind: "distributeur", name: "Comptoir du Saloum", city: "Kaolack", address: "Léona, rue 7 (adresse fictive)", description: "Distribution alimentaire dans le Saloum.", status: "Actif", hubId: "kao", lat: 14.14, lng: -16.09 },
  { id: "d2", kind: "distributeur", name: "Marché Ocass Distribution", city: "Touba", address: "Marché Ocass, bloc C (adresse fictive)", description: "Demi-gros pour les commerçants de Touba.", status: "Actif", hubId: "tou", lat: 14.855, lng: -15.87 },
  { id: "d3", kind: "distributeur", name: "Boutiques du Ndiambour", city: "Louga", address: "Avenue de la Gare (adresse fictive)", description: "Réseau de boutiques de quartier.", status: "Actif", hubId: "lou", lat: 15.625, lng: -16.235 },
  { id: "d4", kind: "distributeur", name: "Niani Commerce", city: "Tambacounda", address: "Quartier Liberté (adresse fictive)", description: "Distribution vers l'est et les zones frontalières.", status: "Actif", hubId: "tam", lat: 13.78, lng: -13.66 },
  { id: "d5", kind: "distributeur", name: "Casa Distribution", city: "Ziguinchor", address: "Boucotte, rue 3 (adresse fictive)", description: "Distribution en Casamance.", status: "Actif", hubId: "zig", lat: 12.565, lng: -16.28 },
  { id: "d6", kind: "distributeur", name: "Sine Marché", city: "Fatick", address: "Marché central (adresse fictive)", description: "Commerce de détail et demi-gros.", status: "Actif", hubId: "fat", lat: 14.345, lng: -16.415 },
];

export const VEHICLES: Vehicle[] = [
  { id: "CAM-01", plate: "DK-4821-BC", type: "Camion moyen", capacityT: 12, ratePerKm: 520, status: "Disponible", hubId: "dkr", lat: 14.689, lng: -17.436 },
  { id: "CAM-02", plate: "DK-1177-AF", type: "Camion lourd", capacityT: 28, ratePerKm: 780, status: "Disponible", hubId: "dia", lat: 14.732, lng: -17.2 },
  { id: "CAM-03", plate: "TH-0932-AA", type: "Camionnette", capacityT: 3.5, ratePerKm: 310, status: "Disponible", hubId: "thi", lat: 14.776, lng: -16.933 },
  { id: "FRG-01", plate: "TH-5520-AB", type: "Véhicule frigorifique", capacityT: 8, ratePerKm: 640, status: "En livraison", hubId: "mbo", lat: 14.426, lng: -16.951 },
  { id: "CAM-05", plate: "KL-2204-AC", type: "Camion léger", capacityT: 7, ratePerKm: 420, status: "En pause", hubId: "kao", lat: 14.158, lng: -16.084 },
  { id: "CAM-06", plate: "DL-7741-AA", type: "Camion moyen", capacityT: 14, ratePerKm: 560, status: "En chargement", hubId: "dio", lat: 14.649, lng: -16.225 },
  { id: "CAM-07", plate: "DK-9006-BD", type: "Camion lourd", capacityT: 30, ratePerKm: 810, status: "Disponible", hubId: "dkr", lat: 14.677, lng: -17.435 },
  { id: "CAM-08", plate: "SL-3318-AA", type: "Camion léger", capacityT: 6, ratePerKm: 400, status: "Indisponible", hubId: "stl", lat: 16.018, lng: -16.472 },
];

export const PERTURBATIONS: Perturbation[] = [
  { id: "p-travaux", kind: "Travaux", edgeId: "fat-kao-a", detail: "Autoroute Fatick–Kaolack en réfection : coût ×2,6 et durée ×2,2", costFactor: 2.6, timeFactor: 2.2, tollExtra: 0, closed: false },
  { id: "p-bouchon", kind: "Embouteillage", edgeId: "dkr-rfq", detail: "RN1 saturée à Thiaroye : coût ×1,25 et durée ×1,8", costFactor: 1.25, timeFactor: 1.8, tollExtra: 0, closed: false },
  { id: "p-ferme", kind: "Route fermée", edgeId: "mbo-fat-a", detail: "Autoroute Mbour–Fatick fermée dans les deux sens", costFactor: 1, timeFactor: 1, tollExtra: 0, closed: true },
  { id: "p-peage", kind: "Hausse du péage", edgeId: "fat-kao-a", detail: "Péage Fatick–Kaolack : + 6 000 FCFA", costFactor: 1, timeFactor: 1, tollExtra: 6000, closed: false },
];

export const ORDER = {
  id: "CMD-2026-0142",
  product: "Riz brisé importé",
  weightT: 9.5,
  clientId: "e1",
  originId: "dkr",
  destinationId: "kao",
};

/** Trucks are slower than the car-based durations of the road data. */
export const TRUCK_TIME_FACTOR = 1.3;

export const hubById = (id: string) => HUBS.find((h) => h.id === id);
export const edgeById = (id: string) => EDGES.find((e) => e.id === id);

/**
 * Return-freight offer (act 3 of the demo): after the delivery the truck must go back to Dakar empty.
 * Baol Agro pays to carry groundnuts from Diourbel to Fatick, in that direction only, so on the cost
 * criterion the arc Diourbel → Fatick weighs (transport + tolls − revenue) and can become negative.
 * With CAM-01 (520 FCFA/km) the thresholds are exact:
 *   - up to 36 404 FCFA the detour is not worth it (Dijkstra and Bellman-Ford agree);
 *   - between 36 405 and 47 736 FCFA Dijkstra misses the cheaper return, Bellman-Ford finds it
 *     (Fatick is settled at 22 096 by the new motorway before Diourbel is extracted);
 *   - above 47 736 FCFA (= 2 × 23 868, a Diourbel ⇄ Fatick round trip) the cycle is negative.
 */
export type FreightOffer = { id: string; from: string; to: string; shipper: string; cargo: string; tons: number; revenue: number };

export const FREIGHT_OFFER: FreightOffer = {
  id: "fret-arachide",
  from: "dio",
  to: "fat",
  shipper: "Baol Agro (fictif)",
  cargo: "Arachide décortiquée",
  tons: 8,
  revenue: 42000,
};

export const RETURN_TRIP = { origin: "kao", destination: "dkr" } as const;
