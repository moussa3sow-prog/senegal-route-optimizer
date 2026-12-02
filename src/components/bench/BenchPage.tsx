import { Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { benchOne, DENSITY, type BenchRow, type Density } from "@/lib/bench";

// Reference categorical palette (validated for colour-vision deficiencies), fixed order, never cycled.
const SERIES = [
  { key: "heap", label: "Dijkstra · tas binaire", bound: "(V + E) log₂ V", color: "#257de0" },
  { key: "array", label: "Dijkstra · tableau", bound: "V² + E", color: "#f47230" },
  { key: "bf", label: "Bellman-Ford", bound: "V × E", color: "#00b894" },
] as const;
type Key = (typeof SERIES)[number]["key"];

const fmt = (n: number) =>
  Math.round(n)
    .toLocaleString("fr-FR")
    .replace(/[\u202f\u00a0]/g, " ");
const short = (n: number) =>
  n >= 1e6
    ? `${(n / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} M`
    : n >= 1e3
      ? `${Math.round(n / 1e3)} k`
      : String(n);
const boundOf = (key: Key, V: number, E: number) =>
  key === "heap" ? (V + E) * Math.log2(V) : key === "array" ? V * V + E : V * E;

function Chart({ rows, density }: { rows: BenchRow[]; density: Density }) {
  const [hover, setHover] = useState<{ key: Key; i: number } | null>(null);
  const W = 760;
  const H = 360;
  const m = { l: 64, r: 150, t: 34, b: 44 };
  const sizes = DENSITY[density].sizes;
  const xMax = sizes[sizes.length - 1]!;
  const all = rows.flatMap((r) => [r.heap, r.array, r.bf]);
  const yMin = Math.max(1, 10 ** Math.floor(Math.log10(Math.min(...all, 1e3))));
  const yMax = 10 ** Math.ceil(Math.log10(Math.max(...all, 1e4)));
  const x = (v: number) => m.l + (v / xMax) * (W - m.l - m.r);
  const y = (v: number) =>
    m.t +
    (1 - (Math.log10(v) - Math.log10(yMin)) / (Math.log10(yMax) - Math.log10(yMin))) *
      (H - m.t - m.b);
  const ticksY: number[] = [];
  for (let p = Math.log10(yMin); p <= Math.log10(yMax); p++) ticksY.push(10 ** p);
  const last = rows[rows.length - 1];

  // Direct labels at the end of each line, nudged apart if they collide.
  const ends = last
    ? SERIES.map((s) => ({ s, y: y(last[s.key]) }))
        .sort((a, b) => a.y - b.y)
        .map((e, i, arr) => {
          if (i > 0 && e.y - arr[i - 1]!.y < 16) e.y = arr[i - 1]!.y + 16;
          return e;
        })
    : [];

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label="Opérations comptées en fonction du nombre de sommets, échelle logarithmique"
      >
        {ticksY.map((t) => (
          <g key={t}>
            <line
              x1={m.l}
              x2={W - m.r}
              y1={y(t)}
              y2={y(t)}
              stroke="currentColor"
              className="text-border"
              strokeWidth={1}
            />
            <text
              x={m.l - 8}
              y={y(t) + 4}
              textAnchor="end"
              className="fill-muted-foreground text-[11px]"
            >
              {short(t)}
            </text>
          </g>
        ))}
        {sizes.map((v) => (
          <text
            key={v}
            x={x(v)}
            y={H - m.b + 18}
            textAnchor="middle"
            className="fill-muted-foreground text-[11px]"
          >
            {v}
          </text>
        ))}
        <text
          x={(m.l + W - m.r) / 2}
          y={H - 6}
          textAnchor="middle"
          className="fill-muted-foreground text-[11px]"
        >
          Nombre de sommets V
        </text>
        <text x={14} y={12} className="fill-muted-foreground text-[11px]">
          opérations (log)
        </text>
        {SERIES.map((s) => (
          <g key={s.key}>
            <polyline
              points={rows.map((r) => `${x(r.V)},${y(r[s.key])}`).join(" ")}
              fill="none"
              stroke={s.color}
              strokeWidth={2}
              strokeLinejoin="round"
            />
            {rows.map((r, i) => (
              <circle
                key={r.V}
                cx={x(r.V)}
                cy={y(r[s.key])}
                r={hover?.key === s.key && hover.i === i ? 6 : 4}
                fill={s.color}
                stroke="var(--card)"
                strokeWidth={2}
              />
            ))}
            {rows.map((r, i) => (
              <circle
                key={`hit${r.V}`}
                cx={x(r.V)}
                cy={y(r[s.key])}
                r={12}
                fill="transparent"
                onMouseEnter={() => setHover({ key: s.key, i })}
                onMouseLeave={() => setHover(null)}
              />
            ))}
          </g>
        ))}
        {ends.map((e) => (
          <g key={e.s.key}>
            <line
              x1={W - m.r + 6}
              x2={W - m.r + 16}
              y1={e.y}
              y2={e.y}
              stroke={e.s.color}
              strokeWidth={2}
            />
            <text x={W - m.r + 20} y={e.y + 4} className="fill-foreground text-[11px] font-medium">
              {e.s.label}
            </text>
          </g>
        ))}
      </svg>
      {hover && rows[hover.i] && (
        <div
          className="pointer-events-none absolute rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-panel"
          style={{
            left: `${(x(rows[hover.i]!.V) / W) * 100}%`,
            top: `${(y(rows[hover.i]![hover.key]) / H) * 100}%`,
            transform: "translate(-50%, calc(-100% - 12px))",
          }}
        >
          <p className="font-semibold">{SERIES.find((s) => s.key === hover.key)!.label}</p>
          <p className="text-muted-foreground">
            V = {fmt(rows[hover.i]!.V)}, E = {fmt(rows[hover.i]!.E)}
          </p>
          <p className="font-mono">{fmt(rows[hover.i]![hover.key])} opérations</p>
        </div>
      )}
    </div>
  );
}

export function BenchPage() {
  const [density, setDensity] = useState<Density>("sparse");
  const [seed, setSeed] = useState(2026);
  const [rows, setRows] = useState<BenchRow[]>([]);
  const [running, setRunning] = useState(false);
  const runId = useRef(0);

  const run = useCallback(() => {
    const id = ++runId.current;
    setRows([]);
    setRunning(true);
    const sizes = DENSITY[density].sizes;
    let i = 0;
    const tick = () => {
      if (id !== runId.current) return;
      const V = sizes[i]!;
      const row = benchOne(V, DENSITY[density].E(V), seed, density);
      setRows((r) => [...r, row]);
      i++;
      if (i < sizes.length) setTimeout(tick, 16);
      else setRunning(false);
    };
    setTimeout(tick, 16);
  }, [density, seed]);

  useEffect(() => {
    run();
  }, [run]);

  const done = !running && rows.length > 0;
  const lastRow = rows[rows.length - 1];
  const crossing = rows.find((r) => r.array < r.heap);
  const insight =
    !done || !lastRow
      ? null
      : density === "sparse"
        ? `Sur un graphe clairsemé comme un réseau routier, à V = ${fmt(lastRow.V)} le tas fait ${Math.round(lastRow.array / lastRow.heap)} fois moins d'opérations que le tableau, et ${Math.round(lastRow.bf / lastRow.heap)} fois moins que Bellman-Ford (${lastRow.bfPasses} passes avant stabilisation).`
        : density === "dense"
          ? crossing
            ? `Sur ce graphe dense aléatoire, le tableau passe devant dès V = ${fmt(crossing.V)}.`
            : `Surprise utile : même dense, le tas reste devant (${fmt(lastRow.heap)} contre ${fmt(lastRow.array)} opérations à V = ${fmt(lastRow.V)}). Avec des poids aléatoires, peu d'arcs améliorent une distance, donc peu d'insertions : E log V est un pire cas, pas le cas moyen. Voir l'onglet « Pire cas du tas ».`
          : crossing
            ? `Pire cas : chaque arc déclenche une insertion, le tas paie E log E. Le tableau O(V²) passe devant dès V = ${fmt(crossing.V)} et reste devant : à V = ${fmt(lastRow.V)}, ${fmt(lastRow.array)} opérations contre ${fmt(lastRow.heap)}. Sur un graphe dense, le tableau est le bon choix.`
            : `Pire cas : chaque arc déclenche une insertion dans le tas.`;

  return (
    <AppShell
      title="Complexité mesurée"
      subtitle="Banc d'essai · opérations comptées, pas millisecondes"
    >
      <main className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-6">
        <div className="mx-auto max-w-5xl space-y-5">
          <div className="flex flex-wrap items-end gap-3">
            <div
              role="radiogroup"
              aria-label="Type de graphe"
              className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1"
            >
              {(Object.keys(DENSITY) as Density[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  role="radio"
                  aria-checked={density === d}
                  onClick={() => setDensity(d)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium ${density === d ? "bg-card shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {DENSITY[d].name}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm">
              Graine
              <input
                type="number"
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value) || 0)}
                className="w-24 rounded-md border border-border bg-card px-2 py-1.5 font-mono text-sm"
              />
            </label>
            <button
              type="button"
              onClick={run}
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
            >
              <Play className="size-4" />{" "}
              {running ? `Calcul… ${rows.length}/${DENSITY[density].sizes.length}` : "Relancer"}
            </button>
            <p className="text-xs text-muted-foreground">
              {DENSITY[density].label}.{density !== "worst" && " Même graine = mêmes graphes."}
            </p>
          </div>

          <section className="rounded-xl border border-border bg-card p-4">
            <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Légende">
              {SERIES.map((s) => (
                <span key={s.key} className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 rounded-full" style={{ background: s.color }} />
                  {s.label} <span className="text-muted-foreground">· borne {s.bound}</span>
                </span>
              ))}
            </div>
            <Chart rows={rows} density={density} />
            {insight && <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-sm">{insight}</p>}
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Mesures et bornes théoriques
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-1.5 text-left font-semibold">V</th>
                    <th className="py-1.5 font-semibold">E</th>
                    {SERIES.map((s) => (
                      <th key={s.key} className="py-1.5 font-semibold">
                        {s.label}
                        <br />
                        <span className="font-normal">mesuré / borne</span>
                      </th>
                    ))}
                    <th className="py-1.5 font-semibold">Passes BF</th>
                    <th className="py-1.5 font-semibold">Mêmes distances</th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  {rows.map((r) => (
                    <tr key={r.V} className="border-b border-border/60">
                      <td className="py-1.5 text-left">{fmt(r.V)}</td>
                      <td>{fmt(r.E)}</td>
                      {SERIES.map((s) => (
                        <td key={s.key}>
                          {fmt(r[s.key])}{" "}
                          <span className="text-muted-foreground">
                            / {short(boundOf(s.key, r.V, r.E))}
                          </span>
                        </td>
                      ))}
                      <td>
                        {r.bfPasses} <span className="text-muted-foreground">/ {fmt(r.V - 1)}</span>
                      </td>
                      <td className={r.agree ? "text-success" : "text-destructive"}>
                        {r.agree ? "oui" : "non"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              Opérations : comparaisons de clés dans la structure de priorité et arcs examinés.
              Bellman-Ford s'arrête dès qu'une passe ne change rien : en pratique bien moins que V −
              1 passes, mais la borne V × E reste le pire cas. La dernière colonne vérifie que les
              trois algorithmes trouvent exactement les mêmes distances.
            </p>
          </section>
        </div>
      </main>
    </AppShell>
  );
}
