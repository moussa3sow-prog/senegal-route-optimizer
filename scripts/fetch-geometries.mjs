// Replaces the schematic traces of the 2026 roads by real ones, computed on OpenStreetMap by OSRM.
// Run once from a machine with internet access:   node scripts/fetch-geometries.mjs
// It rewrites src/data/road-geometries.json for the edges listed below and prints km and minutes
// so that src/data/network.ts can be updated with the measured values (remove `schematic: true`).
//
// OSRM picks the fastest road between the waypoints: the `via` points force the motorway or the
// national road. They are approximate; check each result on the map before keeping it.

import fs from "node:fs";

const FILE = new URL("../src/data/road-geometries.json", import.meta.url);
const OSRM = "https://router.project-osrm.org/route/v1/driving";

// [lng, lat] pairs, from the first hub of the edge to the second.
const ROUTES = {
  "dkr-rfq": { via: [[-17.429, 14.683], [-17.37, 14.735], [-17.273, 14.716]] }, // RN1 by Thiaroye
  "rfq-dia": { via: [[-17.273, 14.716], [-17.189, 14.7255]] },
  "dia-mbo-n1": { via: [[-17.189, 14.7255], [-17.02, 14.59], [-16.96, 14.419]] }, // RN1 by Sindia
  "mbo-fat-a": { via: [[-16.96, 14.419], [-16.70, 14.42], [-16.406, 14.336]] }, // motorway by Thiadiaye
  "fat-kao-a": { via: [[-16.406, 14.336], [-16.076, 14.152]] },
  "thi-dio-a": { via: [[-16.925, 14.783], [-16.70, 14.77], [-16.233, 14.656]] }, // Ila Touba
  "dio-tou-a": { via: [[-16.233, 14.656], [-15.883, 14.865]] },
};

const geometries = JSON.parse(fs.readFileSync(FILE, "utf8"));
for (const [id, { via }] of Object.entries(ROUTES)) {
  const url = `${OSRM}/${via.map(([lng, lat]) => `${lng},${lat}`).join(";")}?overview=simplified&geometries=geojson`;
  const res = await fetch(url);
  if (!res.ok) {
    console.error(`${id}: HTTP ${res.status}`);
    continue;
  }
  const route = (await res.json()).routes?.[0];
  if (!route) {
    console.error(`${id}: no route`);
    continue;
  }
  const km = Math.round(route.distance / 100) / 10;
  const min = Math.round(route.duration / 60);
  geometries[id] = { km, min, pts: route.geometry.coordinates.map(([lng, lat]) => [Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5]) };
  console.log(`${id}: ${km} km, ${min} min (car) — update network.ts and remove schematic: true`);
  await new Promise((r) => setTimeout(r, 1200)); // be gentle with the public demo server
}
fs.writeFileSync(FILE, JSON.stringify(geometries));
