import "leaflet/dist/leaflet.css";

import L from "leaflet";
import { Anchor, Boxes, Building2, Factory, Store, Truck, Warehouse, type LucideIcon } from "lucide-react";
import { useEffect, useMemo } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GeoJSON, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";

import basemap from "@/data/basemap.json";
import { EDGES, ENTITIES, HUBS, VEHICLES } from "@/data/network";

import { sliceLine, useRoadLines, type LatLng } from "./geometry";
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

/** During navigation: frame the ways out while a decision is pending, otherwise keep the truck centred. */
function NavCamera({ position, follow, focus, focusKey }: { position: LatLng | null; follow: boolean; focus: LatLng[]; focusKey: string }) {
  const map = useMap();
  const deciding = focus.length > 1;
  useEffect(() => {
    if (follow && focus.length > 1) map.fitBounds(L.latLngBounds(focus), { padding: [70, 70], maxZoom: 10 });
    // Reframe once per decision, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, focusKey, follow]);
  const lat = position?.[0];
  const lng = position?.[1];
  useEffect(() => {
    if (!follow || deciding || lat === undefined || lng === undefined) return;
    map.setView([lat, lng], Math.max(map.getZoom(), 10), { animate: false });
  }, [map, follow, deciding, lat, lng]);
  return null;
}

function Layers(props: LogisticsMapProps) {
  const { line: edgeLine, path: pathLine } = useRoadLines();
  const { layers, edges, routes, selectedRoute, origin, destination, selected, onSelect, onPickRoute, nav, onPickCandidate } = props;

  const routeLines = useMemo(() => routes.map((r) => pathLine(r.nodes, r.edgeIds)), [routes, pathLine]);
  const activeLine = routeLines[selectedRoute] ?? [];
  const fitKey = `${origin}>${destination}:${routes[selectedRoute]?.edgeIds.join("-") ?? ""}`;

  const navKey = nav ? `${nav.nodes.join("-")}|${nav.edgeIds.join(",")}` : "";
  const navLine = useMemo(() => (nav ? pathLine(nav.nodes, nav.edgeIds) : []), // eslint-disable-next-line react-hooks/exhaustive-deps
    [navKey, pathLine]);
  const doneLegs = nav?.doneLegs ?? 0;
  const travelled = useMemo(() => (nav ? pathLine(nav.nodes.slice(0, doneLegs + 1), nav.edgeIds.slice(0, doneLegs)) : []), // eslint-disable-next-line react-hooks/exhaustive-deps
    [navKey, doneLegs, pathLine]);
  const currentLeg = useMemo(() => (nav && nav.edgeIds[doneLegs] ? pathLine(nav.nodes.slice(doneLegs, doneLegs + 2), [nav.edgeIds[doneLegs]!]) : []), // eslint-disable-next-line react-hooks/exhaustive-deps
    [navKey, doneLegs, pathLine]);
  const doneLine = nav ? [...travelled, ...(nav.t > 0 ? sliceLine(currentLeg, nav.t) : [])] : [];
  const startHub = nav ? HUBS.find((h) => h.id === nav.nodes[0]) : undefined;
  const truckPosition: LatLng | null = nav ? (doneLine[doneLine.length - 1] ?? navLine[0] ?? (startHub ? [startHub.lat, startHub.lng] : null)) : null;
  const focus = useMemo(() => (nav ? nav.candidates.flatMap((c) => edgeLine(c.edgeId)) : []), // eslint-disable-next-line react-hooks/exhaustive-deps
    [nav?.viewKey, nav?.candidates.length, edgeLine]);
  const isSelected = (kind: string, id: string) => selected?.kind === kind && selected.id === id;

  return (
    <>
      {nav ? <NavCamera position={truckPosition} follow={nav.follow} focus={focus} focusKey={nav.viewKey} /> : <FitRoute line={activeLine} fitKey={fitKey} />}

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
        nav || i === selectedRoute ? null : (
          <Polyline
            key={`alt-${i}-${routes[i]?.edgeIds.join("-")}`}
            positions={line}
            pathOptions={{ className: `st-route st-route--${i} st-route--dim` }}
            eventHandlers={{ click: () => onPickRoute(i) }}
          />
        ),
      )}
      {nav && navLine.length > 1 && (
        <>
          <Polyline key={`nav-casing-${navKey}`} positions={navLine} pathOptions={{ className: "st-route-casing", interactive: false }} />
          <Polyline
            key={`nav-plan-${navKey}-${nav.deciding}`}
            positions={navLine}
            pathOptions={{ className: `st-route st-route--0${nav.deciding ? " st-route--dim" : ""}`, interactive: false }}
          />
        </>
      )}
      {nav && doneLine.length > 1 && <Polyline positions={doneLine} pathOptions={{ className: "st-route st-route--done", interactive: false }} />}
      {nav?.candidates.map((c) => (
        <Polyline
          key={`cand-${c.edgeId}-${c.chosen}`}
          positions={edgeLine(c.edgeId)}
          pathOptions={{ className: `st-cand${c.chosen ? " st-cand--chosen" : ""}` }}
          eventHandlers={{ click: () => onPickCandidate(c.edgeId) }}
        >
          <Tooltip permanent direction="center" className={`st-tip ${c.chosen ? "st-tip--chosen" : "st-tip--cand"}`}>
            {c.label}
          </Tooltip>
        </Polyline>
      ))}
      {!nav && activeLine.length > 1 && (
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

      {nav && truckPosition && (
        <Marker position={truckPosition} icon={pin("live", { size: 38, iconKind: "vehicule" })} zIndexOffset={1000} interactive={false}>
          <Tooltip permanent direction="right" offset={[22, 0]} className="st-tip">
            {nav.label}
          </Tooltip>
        </Marker>
      )}
    </>
  );
}

export default function LogisticsMap(props: LogisticsMapProps) {
  return (
    <MapContainer center={[14.5, -16.4]} zoom={8} minZoom={6} className="h-full w-full al-map" zoomControl={false}>
      {/* Embedded outline of Senegal and its neighbours: the map stays readable with no network. */}
      <GeoJSON
        data={basemap as GeoJSON.FeatureCollection}
        style={(f) => ({ className: `al-land al-land--${String(f?.properties?.code ?? "xx").toLowerCase()}`, fillOpacity: 1 })}
        interactive={false}
      />
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />
      <Layers {...props} />
    </MapContainer>
  );
}
