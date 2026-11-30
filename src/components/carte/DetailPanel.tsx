import { X } from "lucide-react";

import { EDGES, ENTITIES, ENTITY_KIND_LABEL, HUBS, HUB_KIND_LABEL, VEHICLES, hubById } from "@/data/network";
import type { Selection } from "@/components/map/types";
import { fmtFcfa, fmtKm } from "@/lib/routing";

type Row = [label: string, value: string];

function describe(selection: Selection): { title: string; type: string; rows: Row[]; relations: string[] } | null {
  if (selection.kind === "hub") {
    const hub = hubById(selection.id);
    if (!hub) return null;
    const relations = EDGES.filter((e) => e.a === hub.id || e.b === hub.id).map((e) => {
      const other = hubById(e.a === hub.id ? e.b : e.a);
      return `${other?.city ?? "?"} · ${e.road} · ${fmtKm(e.km)}`;
    });
    const attached = ENTITIES.filter((e) => e.hubId === hub.id).map((e) => `${e.name} (${ENTITY_KIND_LABEL[e.kind].toLowerCase()})`);
    return {
      title: hub.name,
      type: HUB_KIND_LABEL[hub.kind],
      rows: [
        ["Ville", hub.city],
        ["Adresse", hub.address],
        ["Description", hub.description],
        ["Statut", hub.status],
        ["Capacité", hub.capacity],
        ["Stock simulé", hub.stock],
      ],
      relations: [...relations, ...attached],
    };
  }
  if (selection.kind === "entity") {
    const entity = ENTITIES.find((e) => e.id === selection.id);
    if (!entity) return null;
    const hub = hubById(entity.hubId);
    return {
      title: entity.name,
      type: ENTITY_KIND_LABEL[entity.kind],
      rows: [
        ["Ville", entity.city],
        ["Adresse", entity.address],
        ["Description", entity.description],
        ["Statut", entity.status],
      ],
      relations: hub ? [`Rattaché à : ${hub.name}`] : [],
    };
  }
  const vehicle = VEHICLES.find((v) => v.id === selection.id);
  if (!vehicle) return null;
  const hub = HUBS.find((h) => h.id === vehicle.hubId);
  return {
    title: `${vehicle.id} · ${vehicle.type}`,
    type: "Véhicule",
    rows: [
      ["Immatriculation", `${vehicle.plate} (fictive)`],
      ["Capacité", `${String(vehicle.capacityT).replace(".", ",")} t`],
      ["Tarif", `${fmtFcfa(vehicle.ratePerKm)} / km`],
      ["État", vehicle.status],
      ["Position simulée", hub ? `Près de ${hub.name}` : "—"],
    ],
    relations: [],
  };
}

export function DetailPanel({ selection, onClose }: { selection: Selection; onClose: () => void }) {
  const info = describe(selection);
  if (!info) return null;
  return (
    <aside
      aria-label="Détails de l'élément sélectionné"
      className="absolute inset-x-3 bottom-3 z-10 max-h-[60%] overflow-y-auto rounded-xl border border-border bg-card p-4 shadow-panel sm:inset-x-auto sm:bottom-auto sm:right-3 sm:top-3 sm:w-80"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">{info.type}</p>
          <h2 className="font-display text-base font-bold leading-snug">{info.title}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer les détails"
          className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
        >
          <X className="size-4" />
        </button>
      </div>
      <dl className="mt-3 space-y-2 text-sm">
        {info.rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2">
            <dt className="text-muted-foreground">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {info.relations.length > 0 && (
        <>
          <h3 className="mt-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Relations</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {info.relations.map((r) => (
              <li key={r} className="rounded-md bg-muted px-2.5 py-1.5">
                {r}
              </li>
            ))}
          </ul>
        </>
      )}
    </aside>
  );
}
