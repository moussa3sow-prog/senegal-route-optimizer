import { Lock } from "lucide-react";

import { HUBS } from "@/data/network";
import type { Step } from "@/lib/trace";

import { city, fmtD, type Algo } from "./scenario";

const SHORT_ID = (id: string) => id.toUpperCase();

/** The binary heap as a tree (index i has children 2i+1, 2i+2). Stale entries are greyed: lazy deletion made visible. */
export function HeapTree({
  step,
  popped,
  fmt = fmtD,
}: {
  step: Step;
  popped: string | null;
  fmt?: (n: number | undefined) => string;
}) {
  const heap = step.heap;
  const settled = new Set(step.settled);
  const MAX = 15;
  const shown = heap.slice(0, MAX);
  const levels = Math.max(1, Math.ceil(Math.log2(shown.length + 1)));
  const W = 400;
  const LH = 52;
  const H = levels * LH + 8;
  const pos = (i: number) => {
    const level = Math.floor(Math.log2(i + 1));
    const first = 2 ** level - 1;
    const slots = 2 ** level;
    return { x: ((i - first + 0.5) / slots) * W, y: level * LH + 22 };
  };
  if (heap.length === 0) {
    return (
      <p className="rounded-lg bg-muted px-3 py-4 text-center text-xs text-muted-foreground">
        Tas vide{popped ? ` : ${city(popped)} vient d'en sortir` : ""}.
      </p>
    );
  }
  return (
    <div>
      {popped && (
        <p className="mb-1 font-mono text-[11px] text-success">
          extraire-min → {SHORT_ID(popped)} sort de la racine, puis tamisage vers le bas
        </p>
      )}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label={`Tas binaire : ${heap.length} entrées`}
      >
        {shown.map((_, i) => {
          if (i === 0) return null;
          const p = pos(i);
          const q = pos((i - 1) >> 1);
          return (
            <line
              key={`l${i}`}
              x1={q.x}
              y1={q.y}
              x2={p.x}
              y2={p.y}
              className="stroke-border"
              strokeWidth={1.5}
            />
          );
        })}
        {shown.map((e, i) => {
          const p = pos(i);
          const stale = settled.has(e.node);
          const root = i === 0;
          const w = levels > 3 ? 46 : 58;
          return (
            <g key={`n${i}-${e.node}-${e.key}`} transform={`translate(${p.x - w / 2} ${p.y - 16})`}>
              <rect
                width={w}
                height={32}
                rx={7}
                className={
                  stale
                    ? "fill-muted stroke-muted-foreground/40"
                    : root
                      ? "fill-warning stroke-warning"
                      : "fill-warning-soft stroke-warning/70"
                }
                strokeWidth={1.5}
                strokeDasharray={stale ? "3 3" : undefined}
              />
              <text
                x={w / 2}
                y={13}
                textAnchor="middle"
                className={`font-mono text-[10px] font-bold ${stale ? "fill-muted-foreground" : root ? "fill-white" : "fill-foreground"}`}
              >
                {SHORT_ID(e.node)}
              </text>
              <text
                x={w / 2}
                y={26}
                textAnchor="middle"
                className={`font-mono text-[9px] ${stale ? "fill-muted-foreground" : root ? "fill-white" : "fill-foreground"}`}
              >
                {fmt(e.key)}
              </text>
            </g>
          );
        })}
      </svg>
      {/* The same heap as it is really stored: an array, children of i at 2i+1 and 2i+2. */}
      <div className="mt-2" aria-label="Tas sous forme de tableau">
        <p className="mb-1 font-mono text-[10px] text-muted-foreground">
          tableau T[i] · parent(i) = ⌊(i − 1) / 2⌋ · enfants 2i + 1, 2i + 2
        </p>
        <div className="flex flex-wrap gap-1">
          {shown.map((e, i) => {
            const stale = settled.has(e.node);
            return (
              <div
                key={`a${i}-${e.node}-${e.key}`}
                className={`min-w-11 rounded-md border px-1.5 py-1 text-center font-mono leading-tight ${stale ? "border-dashed border-muted-foreground/40 bg-muted text-muted-foreground" : i === 0 ? "border-warning bg-warning text-white" : "border-warning/60 bg-warning-soft"}`}
              >
                <div className="text-[9px] opacity-70">[{i}]</div>
                <div className="text-[10px] font-bold">{SHORT_ID(e.node)}</div>
                <div className="text-[9px]">{fmt(e.key)}</div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">
        {heap.length} entrée{heap.length > 1 ? "s" : ""}
        {heap.length > MAX ? ` (${MAX} affichées)` : ""} · en orange la racine = prochaine
        extraction · en gris pointillé une entrée périmée (ville déjà définitive), ignorée à sa
        sortie.
      </p>
    </div>
  );
}

/** d[u] and π[u] for every city, with the history of each distance struck through, as on the board. */
export function DistTable({
  steps,
  index,
  algo,
  target,
  fmt = fmtD,
  unit = "FCFA",
}: {
  steps: Step[];
  index: number;
  algo: Algo;
  target: string;
  fmt?: (n: number | undefined) => string;
  unit?: string;
}) {
  const step = steps[index]!;
  const history: Record<string, number[]> = {};
  for (let i = 0; i <= index; i++) {
    const s = steps[i]!;
    if (s.kind === "init" && s.node) history[s.node] = [0];
    if (s.kind === "relax" && s.node && s.after !== undefined)
      (history[s.node] ??= []).push(s.after);
  }
  const order = [...HUBS].sort((a, b) => {
    const da = step.dist[a.id] ?? Infinity;
    const db = step.dist[b.id] ?? Infinity;
    if (Number.isFinite(da) !== Number.isFinite(db)) return Number.isFinite(da) ? -1 : 1;
    const ia = step.settled.indexOf(a.id);
    const ib = step.settled.indexOf(b.id);
    if (algo === "dijkstra" && (ia >= 0 || ib >= 0)) return ia < 0 ? 1 : ib < 0 ? -1 : ia - ib;
    return a.city.localeCompare(b.city);
  });
  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted-foreground">
          <th className="py-1.5 pr-2 font-semibold">Sommet</th>
          <th className="py-1.5 pr-2 font-semibold">d[u] ({unit})</th>
          <th className="py-1.5 font-semibold">π[u]</th>
        </tr>
      </thead>
      <tbody>
        {order.map((h) => {
          const hist = history[h.id] ?? [];
          const isActive = step.node === h.id && step.kind !== "finish";
          const settled = step.settled.includes(h.id);
          const prev = step.prev[h.id];
          return (
            <tr
              key={h.id}
              className={`border-b border-border/60 ${isActive ? "bg-primary-soft" : ""}`}
            >
              <td className="py-1.5 pr-2">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  {settled ? (
                    <Lock className="size-3 text-success" />
                  ) : (
                    <span
                      className={`size-2 rounded-full ${Number.isFinite(step.dist[h.id] ?? Infinity) ? (algo === "dijkstra" ? "bg-warning" : "bg-primary") : "bg-border"}`}
                    />
                  )}
                  {h.city}
                  {h.id === target && (
                    <span className="text-[10px] text-muted-foreground">(arrivée)</span>
                  )}
                </span>
              </td>
              <td className="py-1.5 pr-2 font-mono">
                {hist.length === 0 ? (
                  <span className="text-muted-foreground">∞</span>
                ) : (
                  <span className="flex flex-wrap items-baseline gap-x-1.5">
                    <s className="text-muted-foreground/70">∞</s>
                    {hist.slice(0, -1).map((v, i) => (
                      <s key={i} className="text-muted-foreground/70">
                        {fmt(v)}
                      </s>
                    ))}
                    <span
                      className={`font-semibold ${settled ? "text-success" : (hist[hist.length - 1] ?? 0) < 0 ? "text-destructive" : ""}`}
                    >
                      {fmt(hist[hist.length - 1])}
                    </span>
                  </span>
                )}
              </td>
              <td className="py-1.5 text-muted-foreground">
                {prev ? city(prev.from) : h.id === steps[0]?.node ? "–" : ""}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Measured counters next to the theoretical bound of the algorithm. */
export function Counters({ step, algo, V, E }: { step: Step; algo: Algo; V: number; E: number }) {
  const c = step.counters;
  const bound = algo === "dijkstra" ? Math.round((V + E) * Math.log2(V)) : V * E;
  const work = algo === "dijkstra" ? c.examined + c.extractions + c.comparisons : c.examined;
  const rows: [string, number][] =
    algo === "dijkstra"
      ? [
          ["Extractions du tas", c.extractions],
          ["Arcs examinés", c.examined],
          ["Relâchements réussis", c.improved],
          ["Entrées périmées", c.stale],
          ["Comparaisons dans le tas", c.comparisons],
        ]
      : [
          ["Passes", c.passes],
          ["Arcs examinés", c.examined],
          ["Relâchements réussis", c.improved],
        ];
  return (
    <div className="space-y-2">
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right font-mono font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <div>
        <div className="flex justify-between text-[11px] text-muted-foreground">
          <span>Opérations mesurées : {work}</span>
          <span>
            Borne {algo === "dijkstra" ? "(V + E) log₂ V" : "V × E"} = {bound}
          </span>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
          <div
            className={`h-full rounded-full ${algo === "dijkstra" ? "bg-primary" : "bg-route-alt-1"}`}
            style={{ width: `${Math.min(100, (work / bound) * 100)}%` }}
          />
        </div>
        <p className="mt-1 text-[11px] text-muted-foreground">
          V = {V} sommets, E = {E} arcs (chaque route compte dans les deux sens).
        </p>
      </div>
    </div>
  );
}

/** Bellman-Ford: d[destination] after each pass. With a negative cycle the curve keeps going down. */
export function PassCurve({
  steps,
  index,
  target,
}: {
  steps: Step[];
  index: number;
  target: string;
}) {
  const points: { pass: number; d: number }[] = [];
  for (let i = 0; i <= index; i++) {
    const s = steps[i]!;
    if (s.kind === "pass-end" && Number.isFinite(s.dist[target] ?? Infinity))
      points.push({ pass: s.pass!, d: s.dist[target]! });
  }
  if (points.length < 1)
    return (
      <p className="text-[11px] text-muted-foreground">
        La courbe de d[{city(target)}] par passe apparaît à la fin de la première passe.
      </p>
    );
  const W = 360;
  const H = 90;
  const maxP = Math.max(...points.map((p) => p.pass), 4);
  const ds = points.map((p) => p.d);
  const lo = Math.min(...ds);
  const hi = Math.max(...ds);
  const y = (d: number) => (hi === lo ? H / 2 : 10 + ((hi - d) / (hi - lo)) * (H - 26));
  const x = (p: number) => 14 + ((p - 1) / Math.max(1, maxP - 1)) * (W - 28);
  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label={`d[${city(target)}] après chaque passe`}
      >
        <polyline
          points={points.map((p) => `${x(p.pass)},${y(p.d)}`).join(" ")}
          fill="none"
          className="stroke-route-alt-1"
          strokeWidth={2.5}
        />
        {points.map((p) => (
          <g key={p.pass}>
            <circle cx={x(p.pass)} cy={y(p.d)} r={3.5} className="fill-route-alt-1" />
            <text
              x={x(p.pass)}
              y={H - 3}
              textAnchor="middle"
              className="fill-muted-foreground text-[9px]"
            >
              {p.pass}
            </text>
          </g>
        ))}
      </svg>
      <p className="text-[11px] text-muted-foreground">
        d[{city(target)}] après chaque passe : {points.map((p) => fmtD(p.d)).join(" › ")}
      </p>
    </div>
  );
}
