import { ClientOnly } from "@tanstack/react-router";
import {
  AlertTriangle,
  ChevronFirst,
  ChevronLast,
  Maximize2,
  Minimize2,
  Network,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  StepBack,
  StepForward,
} from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { FREIGHT_OFFER } from "@/data/network";
import { fmtFcfa } from "@/lib/routing";
import { withBacktrack, type Step } from "@/lib/trace";

import { clock as clockLabel, useJourney } from "./journey";
import { JourneyPanel, journeySentence } from "./JourneyPanels";
import { Counters, DistTable, HeapTree, PassCurve } from "./Panels";
import {
  ACTS,
  city,
  durationOf,
  fmtD,
  isMilestone,
  narrate,
  runBoth,
  thresholds,
  type Act,
  type Algo,
} from "./scenario";
import { usePlayer } from "./usePlayer";

const AlgoMap = lazy(() => import("./AlgoMap"));

const SPEEDS = [0.5, 1, 2, 4] as const;

const NEUTRAL_STEP: Step = {
  kind: "finish",
  dist: {},
  prev: {},
  settled: [],
  heap: [],
  counters: { extractions: 0, examined: 0, improved: 0, stale: 0, comparisons: 0, passes: 0 },
};

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
      {children}
    </h2>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { id: T; label: string; hint?: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid gap-1 rounded-lg bg-muted p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={`rounded-md px-2 py-1.5 text-sm font-medium transition-colors ${value === o.id ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
        >
          {o.label}
          {o.hint && (
            <span className="ml-1 font-mono text-[10px] text-muted-foreground">{o.hint}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export function AlgoPage() {
  const [act, setAct] = useState<Act>("aller");
  const [algo, setAlgo] = useState<Algo>("dijkstra");
  const [revenue, setRevenue] = useState(FREIGHT_OFFER.revenue);
  const [graphView, setGraphView] = useState(false);
  const [graphT, setGraphT] = useState(0);
  // Presentation mode: hides the app sidebar and asks the browser for full screen, so the map gets the room.
  const [focus, setFocus] = useState(false);
  const toggleFocus = useCallback(() => {
    setFocus((f) => {
      const next = !f;
      try {
        if (next && !document.fullscreenElement) void document.documentElement.requestFullscreen();
        if (!next && document.fullscreenElement) void document.exitFullscreen();
      } catch {
        /* full screen refused (iframe, old browser): the layout change alone still helps */
      }
      return next;
    });
  }, []);
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setFocus(false);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const { origin, destination } = ACTS[act];
  const rev = act === "retour" ? revenue : 0;
  const run = useMemo(() => runBoth(act, rev), [act, rev]);
  const limits = useMemo(() => thresholds(), []);
  const trace = algo === "dijkstra" ? run.dijkstra : run.bellmanFord;
  const steps = useMemo(() => withBacktrack(trace, destination), [trace, destination]);

  const dur = useCallback((s: Step) => durationOf(s, algo), [algo]);
  const player = usePlayer(steps, dur, isMilestone, `${act}|${algo}|${rev}`);
  const { step, index } = player;
  const journey = useJourney(act === "imprevu");
  const isJourney = act === "imprevu";

  // Morph between the real map and the board graph.
  useEffect(() => {
    const from = graphT;
    const to = graphView ? 1 : 0;
    if (from === to) return;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 1100);
      const e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
      setGraphT(from + (to - from) * e);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graphView]);

  const errorIndex = useMemo(
    () => run.dijkstra.steps.findIndex((s) => s.kind === "blocked-settled" && s.after! < s.before!),
    [run.dijkstra.steps],
  );
  const pendingJump = useRef<number | null>(null);
  useEffect(() => {
    if (pendingJump.current !== null) {
      player.go(pendingJump.current);
      pendingJump.current = null;
    }
  }, [algo, act, player]);
  const showError = () => {
    if (algo === "dijkstra") player.go(errorIndex);
    else {
      pendingJump.current = errorIndex;
      setAlgo("dijkstra");
    }
  };

  // Keyboard driving, so the presenter never needs the mouse in front of the jury.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA"))
        return;
      if (isJourney) {
        if (e.key === " ") {
          e.preventDefault();
          if (journey.playing) journey.setPlaying(false);
          else journey.start();
          return;
        }
        if (e.key === "Home") return journey.reset();
        if (e.key.toLowerCase() === "a") return journey.skipToIncident();
        if (e.key.toLowerCase() === "n") return journey.stepNext();
      }
      if (e.key === " ") {
        e.preventDefault();
        player.toggle();
      } else if (
        isJourney &&
        (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "End")
      ) {
        return;
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        player.next(e.shiftKey);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        player.prev(e.shiftKey);
      } else if (e.key.toLowerCase() === "n") player.playStep();
      else if (e.key === "Home") player.go(0);
      else if (e.key === "End") player.go(player.last);
      else if (e.key.toLowerCase() === "g") setGraphView((v) => !v);
      else if (e.key.toLowerCase() === "f") toggleFocus();
      else if (e.key.toLowerCase() === "d") setAlgo("dijkstra");
      else if (e.key.toLowerCase() === "b") setAlgo("bellman-ford");
      else if (e.key === "1") setAct("aller");
      else if (e.key === "2") setAct("imprevu");
      else if (e.key === "3") setAct("retour");
      else if (e.key.toLowerCase() === "e" && act === "retour" && errorIndex >= 0) showError();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // The path appears while it is read (π followed back from the target), then stays highlighted.
  const pathArcs = step.pathArcs ?? null;
  const routeDone = step.kind === "route";
  const cycle = step.kind === "cycle" ? (step.cycle ?? null) : null;
  const cycleGain = useMemo(() => {
    const c = run.bellmanFord.negativeCycle;
    if (!c) return null;
    let total = 0;
    c.forEach((u, i) => {
      const v = c[(i + 1) % c.length]!;
      total += Math.min(
        ...run.graph.arcs.filter((a) => a.from === u && a.to === v).map((a) => a.weight),
      );
    });
    return -total;
  }, [run]);

  const zone = run.bellmanFord.negativeCycle
    ? 3
    : run.dPath && run.bfPath && run.bfPath.cost < run.dPath.cost
      ? 2
      : 1;
  // Act 3, zone 2: Dijkstra reads a path that is not the cheapest. The ending must say so.
  const wrongRoute = routeDone && algo === "dijkstra" && zone === 2 && run.bfPath !== null;
  const sentence =
    (wrongRoute
      ? narrate(step, trace, destination).replace("Chemin retenu", "Chemin rendu par Dijkstra")
      : narrate(step, trace, destination)) +
    (wrongRoute
      ? ` Mais Bellman-Ford trouve ${fmtD(run.bfPath!.cost)} : à cause de l'arc négatif, Dijkstra n'a pas rendu le plus court chemin.`
      : "");
  const V = run.graph.nodes.length;
  const E = run.graph.arcs.length;
  const max = 60000;
  const pct = (v: number) => `${(v / max) * 100}%`;
  const freightArc = run.graph.arcs.find(
    (a) => a.from === FREIGHT_OFFER.from && a.to === FREIGHT_OFFER.to,
  );

  const jsc = journey.sc;
  const after = journey.phase === "racing" || journey.phase === "done";
  const fromIdx = jsc.plan0.nodes.indexOf(jsc.decision.node);
  const journeyOverlay = {
    plan: journey.phase === "recompute" ? null : after ? jsc.plan1 : jsc.plan0,
    oldPlan:
      after || journey.phase === "recompute"
        ? { nodes: jsc.plan0.nodes.slice(fromIdx), edgeIds: jsc.plan0.edgeIds.slice(fromIdx) }
        : null,
    trucks: journey.phase === "recompute" ? journey.trucks.slice(0, 1) : journey.trucks,
    incident: journey.incidentVisible
      ? {
          edgeId: jsc.incident.edgeId,
          label: `Accident · bloqué jusqu'à ${clockLabel(jsc.incident.until)}`,
        }
      : null,
  };

  return (
    <AppShell
      collapsed={focus}
      title="Voir l'algorithme"
      subtitle={`${ACTS[act].label} · ${city(origin)} → ${city(destination)} · critère ${isJourney ? "durée" : "coût"}, camion CAM-01`}
    >
      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section
          aria-label="Contrôles et état de l'algorithme"
          className="order-2 min-h-0 flex-1 space-y-5 overflow-y-auto border-border bg-card p-4 lg:order-1 lg:w-[26rem] lg:flex-none lg:border-r lg:p-5"
        >
          <div className="space-y-2">
            <Segmented<Act>
              label="Acte"
              value={act}
              onChange={setAct}
              options={[
                { id: "aller", label: "Aller", hint: "1" },
                { id: "imprevu", label: "Imprévu", hint: "2" },
                { id: "retour", label: "Retour", hint: "3" },
              ]}
            />
            <p className="text-xs leading-relaxed text-muted-foreground">{ACTS[act].story}</p>
          </div>

          {isJourney ? (
            <JourneyPanel journey={journey} />
          ) : (
            <>
              <div className="space-y-2">
                <SectionTitle>Algorithme</SectionTitle>
                <Segmented<Algo>
                  label="Algorithme"
                  value={algo}
                  onChange={setAlgo}
                  options={[
                    { id: "dijkstra", label: "Dijkstra", hint: "D" },
                    { id: "bellman-ford", label: "Bellman-Ford", hint: "B" },
                  ]}
                />
              </div>

              {act === "retour" && (
                <div className="space-y-3 rounded-xl border border-border p-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <SectionTitle>Recette du fret Diourbel → Fatick</SectionTitle>
                    <span className="font-mono text-sm font-semibold">{fmtFcfa(revenue)}</span>
                  </div>
                  <div className="relative pt-1">
                    <div className="flex h-2 overflow-hidden rounded-full" aria-hidden>
                      <div className="bg-success/70" style={{ width: pct(limits.wrong) }} />
                      <div
                        className="bg-warning"
                        style={{ width: pct(limits.cycle - limits.wrong) }}
                      />
                      <div className="flex-1 bg-destructive/80" />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={max}
                      step={100}
                      value={revenue}
                      onChange={(e) => setRevenue(Number(e.target.value))}
                      aria-label="Recette du fret en FCFA"
                      className="absolute inset-x-0 -top-0.5 h-3 w-full cursor-pointer appearance-none bg-transparent accent-foreground"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-[11px] leading-tight">
                    <button
                      type="button"
                      onClick={() => setRevenue(30000)}
                      className={`rounded-md p-1.5 text-left ${zone === 1 ? "bg-success-soft font-semibold text-success" : "text-muted-foreground hover:bg-muted"}`}
                    >
                      Zone 1 · jusqu'à {fmtD(limits.wrong - 1)}
                      <br />
                      accord
                    </button>
                    <button
                      type="button"
                      onClick={() => setRevenue(42000)}
                      className={`rounded-md p-1.5 text-left ${zone === 2 ? "bg-warning-soft font-semibold text-warning-foreground" : "text-muted-foreground hover:bg-muted"}`}
                    >
                      Zone 2 · de {fmtD(limits.wrong)}
                      <br />
                      Dijkstra se trompe
                    </button>
                    <button
                      type="button"
                      onClick={() => setRevenue(48000)}
                      className={`rounded-md p-1.5 text-left ${zone === 3 ? "bg-destructive/10 font-semibold text-destructive" : "text-muted-foreground hover:bg-muted"}`}
                    >
                      Zone 3 · dès {fmtD(limits.cycle)}
                      <br />
                      cycle négatif
                    </button>
                  </div>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    Poids de l'arc Diourbel → Fatick : transport 23 868 − recette ={" "}
                    <span
                      className={`font-mono font-semibold ${(freightArc?.weight ?? 0) < 0 ? "text-destructive" : "text-foreground"}`}
                    >
                      {fmtD(freightArc?.weight)}
                    </span>
                    . Le sens Fatick → Diourbel reste à 23 868. Seuils calculés sur les données, pas
                    saisis à la main : au-delà de {fmtD(limits.wrong - 1)}, le détour par Diourbel
                    devient rentable ; au-delà de {fmtD(limits.cycle - 1)} = 2 × 23 868, un
                    aller-retour Diourbel ⇄ Fatick rapporte de l'argent.
                  </p>
                </div>
              )}

              <div className="space-y-2 rounded-xl border border-border p-3">
                <SectionTitle>Comparateur · même graphe, même départ</SectionTitle>
                <dl className="space-y-2 text-xs">
                  {(
                    [
                      ["Dijkstra", run.dPath, null],
                      ["Bellman-Ford", run.bfPath, run.bellmanFord.negativeCycle],
                    ] as const
                  ).map(([name, path, neg]) => (
                    <div
                      key={name}
                      className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-baseline gap-2"
                    >
                      <dt className="font-semibold">{name}</dt>
                      <dd className="truncate text-muted-foreground">
                        {neg
                          ? `cycle ${neg.map(city).join(" ⇄ ")}`
                          : path
                            ? path.nodes.map(city).join(" › ")
                            : "inaccessible"}
                      </dd>
                      <dd
                        className={`font-mono font-semibold ${neg ? "text-destructive" : name === "Dijkstra" && zone === 2 ? "text-warning-foreground" : "text-success"}`}
                      >
                        {neg ? "−∞" : path ? fmtD(path.cost) : "∞"}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="text-[11px] text-muted-foreground">
                  Arcs examinés : Dijkstra {run.dijkstra.steps.at(-1)!.counters.examined},
                  Bellman-Ford {run.bellmanFord.steps.at(-1)!.counters.examined}.
                </p>
                {zone === 2 && run.dPath && run.bfPath && (
                  <div className="rounded-lg bg-warning-soft p-2.5 text-xs text-warning-foreground">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="size-3.5" /> Dijkstra rate{" "}
                      {fmtFcfa(run.dPath.cost - run.bfPath.cost)} d'économie
                    </p>
                    <button
                      type="button"
                      onClick={showError}
                      className="mt-1.5 rounded-md bg-card px-2 py-1 font-medium text-foreground shadow-xs hover:bg-muted"
                    >
                      Voir l'instant où il se trompe (E)
                    </button>
                  </div>
                )}
                {zone === 3 && cycleGain !== null && (
                  <p className="rounded-lg bg-destructive/10 p-2.5 text-xs text-destructive">
                    Chaque tour Diourbel → Fatick → Diourbel rapporte {fmtFcfa(cycleGain)} : en
                    tournant en rond on gagnerait à l'infini. Le modèle est faux (une cargaison ne
                    se charge qu'une fois) et Bellman-Ford le détecte.
                  </p>
                )}
              </div>

              {algo === "dijkstra" ? (
                <div className="space-y-2">
                  <SectionTitle>File de priorité : tas binaire</SectionTitle>
                  <HeapTree
                    step={step}
                    popped={step.kind === "extract" ? (step.node ?? null) : null}
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <SectionTitle>Passes de Bellman-Ford</SectionTitle>
                  <p className="text-xs">
                    Passe{" "}
                    <span className="font-mono font-semibold">
                      {step.pass ?? step.counters.passes ?? 0}
                    </span>{" "}
                    sur au plus V − 1 = <span className="font-mono">{V - 1}</span>
                    {step.kind === "check" && " · passe de contrôle"}
                  </p>
                  <PassCurve steps={steps} index={index} target={destination} />
                </div>
              )}

              <div className="space-y-2">
                <SectionTitle>Tableau d[u] / π[u]</SectionTitle>
                <DistTable steps={steps} index={index} algo={algo} target={destination} />
              </div>

              <div className="space-y-2">
                <SectionTitle>Complexité mesurée</SectionTitle>
                <Counters step={step} algo={algo} V={V} E={E} />
              </div>
            </>
          )}
        </section>

        <div className="relative isolate order-1 h-[52dvh] shrink-0 lg:order-2 lg:h-auto lg:flex-1">
          <div className="absolute inset-0 z-0">
            <ClientOnly
              fallback={
                <div className="grid h-full place-items-center bg-muted text-sm text-muted-foreground">
                  Chargement de la carte…
                </div>
              }
            >
              <Suspense
                fallback={
                  <div className="grid h-full place-items-center bg-muted text-sm text-muted-foreground">
                    Chargement de la carte…
                  </div>
                }
              >
                {isJourney ? (
                  <AlgoMap
                    graph={journey.phase === "recompute" ? journey.sc.graph1 : journey.sc.graph0}
                    step={journey.recomputeStep ?? NEUTRAL_STEP}
                    stepKey={`journey|${journey.stepIndex}`}
                    pulseMs={420 / journey.speed}
                    algo="dijkstra"
                    origin={
                      journey.phase === "recompute" ? journey.sc.decision.node : journey.sc.origin
                    }
                    target={journey.sc.destination}
                    graphT={graphT}
                    view={graphView ? 1 : 0}
                    pathArcs={null}
                    freight={null}
                    cycle={null}
                    unit="min"
                    showValues={journey.phase === "recompute"}
                    journey={journeyOverlay}
                  />
                ) : (
                  <AlgoMap
                    graph={run.graph}
                    step={step}
                    stepKey={`${act}|${algo}|${rev}|${index}`}
                    pulseMs={durationOf(step, algo) / player.speed}
                    algo={algo}
                    origin={origin}
                    target={destination}
                    graphT={graphT}
                    view={graphView ? 1 : 0}
                    pathArcs={pathArcs}
                    routeWarn={wrongRoute}
                    routeLabel={
                      !routeDone
                        ? null
                        : wrongRoute
                          ? `Dijkstra · ${fmtD(trace.dist[destination])} FCFA · pas optimal`
                          : `Chemin retenu · ${fmtD(trace.dist[destination])} FCFA`
                    }
                    freight={
                      act === "retour" ? { from: FREIGHT_OFFER.from, to: FREIGHT_OFFER.to } : null
                    }
                    cycle={cycle}
                  />
                )}
              </Suspense>
            </ClientOnly>
          </div>

          <div className="pointer-events-none absolute left-3 right-3 top-3 z-10 flex flex-wrap items-start justify-between gap-2">
            {isJourney ? (
              <ul
                className="pointer-events-auto flex flex-wrap gap-x-3 gap-y-1 rounded-lg border border-border bg-card/95 px-3 py-2 text-[11px] shadow-panel"
                aria-label="Légende"
              >
                <li className="flex items-center gap-1.5">
                  <span className="h-1 w-4 rounded-full bg-primary" /> plan en cours
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="h-1 w-4 rounded-full bg-navy" /> trajet effectué
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="h-0 w-4 border-t-2 border-dotted border-muted-foreground" /> plan
                  abandonné
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="h-0.5 w-4 rounded-full bg-navy/60" /> autoroute à péage (trait
                  foncé)
                </li>
              </ul>
            ) : (
              <ul
                className="pointer-events-auto flex flex-wrap gap-x-3 gap-y-1 rounded-lg border border-border bg-card/95 px-3 py-2 text-[11px] shadow-panel"
                aria-label="Légende"
              >
                <li className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-border" /> non découvert (∞)
                </li>
                {algo === "dijkstra" ? (
                  <>
                    <li className="flex items-center gap-1.5">
                      <span className="size-2.5 rounded-full bg-warning" /> dans le tas
                    </li>
                    <li className="flex items-center gap-1.5">
                      <span className="size-2.5 rounded-full bg-success" /> définitif (cadenas)
                    </li>
                  </>
                ) : (
                  <li className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-primary" /> atteint, peut encore
                    baisser
                  </li>
                )}
                <li className="flex items-center gap-1.5">
                  <span className="h-0.5 w-4 rounded-full bg-primary" /> relâchement
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="h-0.5 w-4 rounded-full bg-success" /> arbre des π
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="h-1.5 w-4 rounded-full bg-primary ring-2 ring-card" /> chemin
                  retenu
                </li>
                {act === "retour" && (
                  <li className="flex items-center gap-1.5">
                    <span className="h-0.5 w-4 rounded-full bg-destructive" /> arc du fret
                  </li>
                )}
              </ul>
            )}
            <div className="pointer-events-auto flex gap-2">
              <button
                type="button"
                onClick={toggleFocus}
                aria-pressed={focus}
                title={focus ? "Quitter le plein écran (F)" : "Plein écran (F)"}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold shadow-panel ${focus ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}
              >
                {focus ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
                <span className="sr-only">{focus ? "Quitter le plein écran" : "Plein écran"}</span>
                <span className="font-mono opacity-70">F</span>
              </button>
              <button
                type="button"
                onClick={() => setGraphView((v) => !v)}
                aria-pressed={graphView}
                title={graphView ? "Revenir à la carte (G)" : "Vue graphe, comme au tableau (G)"}
                className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold shadow-panel ${graphView ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}
              >
                <Network className="size-3.5" />
                <span className={focus ? "" : "sr-only"}>
                  {graphView ? "Revenir à la carte" : "Vue graphe"}
                </span>
                <span className="font-mono opacity-70">G</span>
              </button>
            </div>
          </div>

          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex flex-col items-center gap-2">
            <p
              aria-live="polite"
              className={`pointer-events-auto max-w-3xl rounded-xl border px-4 py-3 text-center text-[15px] font-medium leading-snug shadow-panel ${isJourney ? (journey.phase === "alert" ? "border-destructive bg-card text-destructive" : journey.phase === "done" ? "border-success bg-success-soft text-success" : "border-border bg-card/95") : step.kind === "blocked-settled" && step.after! < step.before! ? "border-warning bg-warning-soft text-warning-foreground" : step.kind === "cycle" ? "border-destructive bg-card text-destructive" : wrongRoute ? "border-warning bg-warning-soft text-warning-foreground" : routeDone ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card/95"}`}
            >
              {isJourney ? journeySentence(journey) : sentence}
            </p>
            {isJourney ? (
              <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-border bg-card/95 p-1.5 shadow-panel">
                <button
                  type="button"
                  onClick={() => (journey.playing ? journey.setPlaying(false) : journey.start())}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
                  title="Espace"
                >
                  {journey.playing ? <Pause className="size-4" /> : <Play className="size-4" />}
                  {journey.playing
                    ? "Pause"
                    : journey.phase === "ready"
                      ? "Départ"
                      : journey.phase === "done"
                        ? "Rejouer"
                        : "Reprendre"}
                </button>
                <button
                  type="button"
                  onClick={journey.stepNext}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary-soft px-3 py-2 text-sm font-semibold text-primary hover:bg-primary/15"
                  title="Avance jusqu'à l'événement suivant, puis s'arrête · N"
                >
                  <StepForward className="size-4" />
                  {journey.phase === "done" ? "Recommencer" : "Suivant"}
                </button>
                <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
                <div
                  role="radiogroup"
                  aria-label="Vitesse de la simulation"
                  className="hidden sm:flex"
                >
                  {SPEEDS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      role="radio"
                      aria-checked={journey.speed === sp}
                      onClick={() => journey.setSpeed(sp)}
                      className={`rounded-md px-2 py-1 font-mono text-xs ${journey.speed === sp ? "bg-muted font-semibold" : "text-muted-foreground hover:text-foreground"}`}
                    >
                      ×{String(sp).replace(".", ",")}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-border bg-card/95 p-1.5 shadow-panel">
                <button
                  type="button"
                  onClick={() => player.go(0)}
                  className="rounded-lg p-2 hover:bg-muted"
                  aria-label="Début (Origine)"
                  title="Début · Origine"
                >
                  <ChevronFirst className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => player.prev(true)}
                  className="rounded-lg p-2 hover:bg-muted"
                  aria-label="Étape clé précédente"
                  title="Étape clé précédente · Maj + ←"
                >
                  <SkipBack className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => player.prev()}
                  className="rounded-lg p-2 hover:bg-muted"
                  aria-label="Pas précédent"
                  title="Pas précédent · ←"
                >
                  <StepBack className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={player.toggle}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
                  aria-label={player.playing ? "Pause" : "Lecture"}
                  title="Lecture / pause · Espace"
                >
                  {player.playing && !player.stepping ? (
                    <Pause className="size-4" />
                  ) : (
                    <Play className="size-4" />
                  )}
                  {player.playing && !player.stepping
                    ? "Pause"
                    : index === 0
                      ? "Lancer"
                      : "Lecture"}
                </button>
                <button
                  type="button"
                  onClick={player.playStep}
                  disabled={index >= player.last || player.stepping}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary-soft px-3 py-2 text-sm font-semibold text-primary hover:bg-primary/15 disabled:opacity-50"
                  title={
                    algo === "dijkstra"
                      ? "Joue l'itération suivante (une extraction et ses relâchements), puis s'arrête · N"
                      : "Joue la passe suivante, puis s'arrête · N"
                  }
                >
                  <StepForward className="size-4" />
                  {player.stepping
                    ? "En cours…"
                    : algo === "dijkstra"
                      ? "Suivant : itération"
                      : "Suivant : passe"}
                </button>
                <button
                  type="button"
                  onClick={() => player.next()}
                  className="rounded-lg p-2 hover:bg-muted"
                  aria-label="Pas suivant"
                  title="Pas suivant · →"
                >
                  <StepForward className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => player.next(true)}
                  className="rounded-lg p-2 hover:bg-muted"
                  aria-label="Étape clé suivante"
                  title="Étape clé suivante · Maj + →"
                >
                  <SkipForward className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => player.go(player.last)}
                  className="rounded-lg p-2 hover:bg-muted"
                  aria-label="Fin"
                  title="Fin · Fin"
                >
                  <ChevronLast className="size-4" />
                </button>
                <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
                <div role="radiogroup" aria-label="Vitesse" className="hidden sm:flex">
                  {SPEEDS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={player.speed === s}
                      onClick={() => player.setSpeed(s)}
                      className={`rounded-md px-2 py-1 font-mono text-xs ${player.speed === s ? "bg-muted font-semibold" : "text-muted-foreground hover:text-foreground"}`}
                    >
                      ×{String(s).replace(".", ",")}
                    </button>
                  ))}
                </div>
                <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
                <span className="hidden px-1 font-mono text-xs text-muted-foreground sm:inline">
                  {index + 1}/{steps.length}
                </span>
              </div>
            )}
          </div>
        </div>
      </main>
    </AppShell>
  );
}
