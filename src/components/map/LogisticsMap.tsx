import "leaflet/dist/leaflet.css";

import L from "leaflet";
import { Anchor, Boxes, Building2, Factory, Store, Truck, Warehouse, type LucideIcon } from "lucide-react";
import { useEffect, useMemo } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";

import { EDGES, ENTITIES, HUBS, VEHICLES } from "@/data/network";

import { edgeLine, pathLine, pointAt, type LatLng } from "./geometry";
import type { LogisticsMapProps } from "./types";

const ICONS: Record<string, LucideIcon> = {
  port: Anchor,
  entrepot: Warehouse,
  centre: Boxes,
  entreprise: Building2,
  fournisseur: Factory,
  distributeur: Store,
  vehicule: Truck,
};

const iconCache = new Map<string, L.DivIcon>();

function pin(kind: string, opts: { size: number; modifiers?: string[]; iconKind?: string }) {
  const key = `${kind}|${opts.size}|${opts.modifiers?.join(",") ?? ""}`;
  const cached = iconCache.get(key);
  if (cached) return cached;
  const Icon = ICONS[opts.iconKind ?? kind] ?? Building2;
  const classes = ["st-pin", `st-pin--${kind}`, ...(opts.modifiers ?? []).map((m) => `st-pin--${m}`)].join(" ");
  const icon = L.divIcon({
    className: "",
    html: `<div class="${classes}">${renderToStaticMarkup(<Icon size={Math.round(opts.size * 0.5)} strokeWidth={2.2} />)}</div>`,
    iconSize: [opts.size, opts.size],
    iconAnchor: [opts.size / 2, opts.size / 2],
  });
  iconCache.set(key, icon);
  return icon;
}

function FitRoute({ line, fitKey }: { line: LatLng[]; fitKey: string }) {
  const map = useMap();
  useEffect(() => {
    if (line.length < 2) return;
    map.fitBounds(L.latLngBounds(line), { paddingTopLeft: [40, 90], paddingBottomRight: [40, 60], maxZoom: 11 });
    // Refit only when the route itself changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fitKey]);
  return null;
}

export default function LogisticsMap(props: LogisticsMapProps) {
  const { layers, edges, routes, selectedRoute, origin, destination, selected, onSelect, onPickRoute, truck } = props;

  const routeLines = useMemo(() => routes.map((r) => pathLine(r.nodes, r.edgeIds)), [routes]);
  const activeLine = routeLines[selectedRoute] ?? [];
  const fitKey = `${origin}>${destination}:${routes[selectedRoute]?.nodes.join("-") ?? ""}`;
  const truckPosition = truck ? pointAt(activeLine, truck.progress) : null;
  const isSelected = (kind: string, id: string) => selected?.kind === kind && selected.id === id;

  return (
    <MapContainer center={[14.5, -16.4]} zoom={8} minZoom={6} className="h-full w-full" zoomControl={false}>
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />
      <FitRoute line={activeLine} fitKey={fitKey} />

      {layers.reseau &&
        EDGES.map((edge) => {
          const display = edges[edge.id];
          const state = display?.closed ? " st-edge--closed" : display?.perturbed ? " st-edge--perturbed" : "";
          return (
            <Polyline key={`${edge.id}${state}`} positions={edgeLine(edge.id)} pathOptions={{ className: `st-edge${state}` }}>
              <Tooltip sticky className="st-tip">
                {display?.label ?? edge.id}
              </Tooltip>
            </Polyline>
          );
        })}

      {routeLines.map((line, i) =>
        i === selectedRoute ? null : (
          <Polyline
            key={`alt-${i}-${routes[i]?.nodes.join("-")}`}
            positions={line}
            pathOptions={{ className: `st-route st-route--${i} st-route--dim` }}
            eventHandlers={{ click: () => onPickRoute(i) }}
          />
        ),
      )}
      {activeLine.length > 1 && (
        <>
          <Polyline key={`casing-${fitKey}`} positions={activeLine} pathOptions={{ className: "st-route-casing", interactive: false }} />
          <Polyline
            key={`active-${selectedRoute}-${fitKey}`}
            positions={activeLine}
            pathOptions={{ className: `st-route st-route--${selectedRoute}`, interactive: false }}
          />
        </>
      )}

      {ENTITIES.filter((e) => layers[e.kind]).map((e) => (
        <Marker
          key={e.id}
          position={[e.lat, e.lng]}
          icon={pin(e.kind, { size: 28, modifiers: ["round", ...(isSelected("entity", e.id) ? ["selected"] : [])] })}
          eventHandlers={{ click: () => onSelect({ kind: "entity", id: e.id }) }}
          title={e.name}
        />
      ))}

      {HUBS.filter((h) => layers[h.kind] || h.id === origin || h.id === destination).map((h) => {
        const endpoint = h.id === origin ? "Départ" : h.id === destination ? "Arrivée" : null;
        const modifiers = [...(endpoint ? ["endpoint"] : []), ...(isSelected("hub", h.id) ? ["selected"] : [])];
        return (
          <Marker
            key={`${h.id}-${endpoint ?? ""}`}
            position={[h.lat, h.lng]}
            icon={pin(h.kind, { size: endpoint ? 42 : 34, modifiers })}
            zIndexOffset={endpoint ? 600 : 300}
            eventHandlers={{ click: () => onSelect({ kind: "hub", id: h.id }) }}
            title={h.name}
          >
            {endpoint && (
              <Tooltip permanent direction="top" offset={[0, -22]} className="st-tip st-tip--end">
                {endpoint} · {h.city}
              </Tooltip>
            )}
          </Marker>
        );
      })}

      {layers.vehicule &&
        VEHICLES.map((v) => (
          <Marker
            key={v.id}
            position={[v.lat, v.lng]}
            icon={pin(v.status === "Disponible" || v.status === "En livraison" ? "vehicule" : "vehicule-off", {
              size: 28,
              iconKind: "vehicule",
              modifiers: isSelected("vehicle", v.id) ? ["selected"] : [],
            })}
            zIndexOffset={400}
            eventHandlers={{ click: () => onSelect({ kind: "vehicle", id: v.id }) }}
            title={`${v.id} · ${v.status}`}
          />
        ))}

      {truck && truckPosition && (
        <Marker position={truckPosition} icon={pin("live", { size: 38, iconKind: "vehicule" })} zIndexOffset={1000} interactive={false}>
          <Tooltip permanent direction="right" offset={[22, 0]} className="st-tip">
            {truck.label}
          </Tooltip>
        </Marker>
      )}
    </MapContainer>
  );
}
