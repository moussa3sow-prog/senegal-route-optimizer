import { FREIGHT_OFFER, ORDER, RETURN_TRIP, VEHICLES, hubById } from "@/data/network";
import type { Graph } from "@/lib/dijkstra";
import { buildGraph, fmtInt } from "@/lib/routing";
import { traceBellmanFord, traceDijkstra, tracePath, type Step, type Trace } from "@/lib/trace";

export type Act = "aller" | "imprevu" | "retour";
export type Algo = "dijkstra" | "bellman-ford";

export const TRUCK = VEHICLES.find((v) => v.id === "CAM-01")!;

export const ACTS: Record<
  Act,
  { label: string; short: string; origin: string; destination: string; story: string }
> = {
  aller: {
    label: "Acte 1 · L'aller",
    short: "Aller",
    origin: ORDER.originId,
    destination: ORDER.destinationId,
    story: `${ORDER.weightT.toString().replace(".", ",")} t de riz du port de Dakar vers Kaolack. Tous les poids sont positifs : Dijkstra s'applique.`,
  },
  imprevu: {
    label: "Acte 2 · L'imprévu",
    short: "Imprévu",
    origin: ORDER.originId,
    destination: ORDER.destinationId,
    story:
      "Le camion roule vers Kaolack sur le plan le plus rapide (critère durée). En route, un accident bloque l'autoroute : Dijkstra est relancé au prochain échangeur, et un camion fantôme garde l'ancien plan pour comparer.",
  },
  retour: {
    label: "Acte 3 · Le retour",
    short: "Retour",
    origin: RETURN_TRIP.origin,
    destination: RETURN_TRIP.destination,
    story: `Le camion rentre à vide. ${FREIGHT_OFFER.shipper} paie pour transporter de l'${FREIGHT_OFFER.cargo.toLowerCase()} de Diourbel vers Fatick : dans ce sens, l'arc rapporte de l'argent et son poids peut devenir négatif.`,
  },
};

export const city = (id: string) => hubById(id)?.city ?? id;

export function graphFor(act: Act, revenue: number): Graph {
  return act === "retour"
    ? buildGraph("cost", TRUCK, [], [{ from: FREIGHT_OFFER.from, to: FREIGHT_OFFER.to, revenue }])
    : buildGraph("cost", TRUCK, []);
}

export function runBoth(act: Act, revenue: number) {
  const graph = graphFor(act, revenue);
  const { origin, destination } = ACTS[act];
  const dijkstra = traceDijkstra(graph, origin, { allowNegative: true });
  const bellmanFord = traceBellmanFord(graph, origin);
  return {
    graph,
    dijkstra,
    bellmanFord,
    dPath: tracePath(dijkstra, destination),
    bfPath: bellmanFord.negativeCycle ? null : tracePath(bellmanFord, destination),
  };
}

export type Zone = 1 | 2 | 3;

export function zoneOf(revenue: number): Zone {
  const r = runBoth("retour", revenue);
  if (r.bellmanFord.negativeCycle) return 3;
  return r.dPath && r.bfPath && r.bfPath.cost < r.dPath.cost ? 2 : 1;
}

/** Thresholds found by search on the real data (never typed by hand): first revenue of zone 2 and of zone 3. */
export function thresholds(max = 80000): { wrong: number; cycle: number } {
  const first = (zone: Zone) => {
    let lo = 0;
    let hi = max;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (zoneOf(mid) >= zone) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  };
  return { wrong: first(2), cycle: first(3) };
}

export const fmtValue = (n: number | undefined) =>
  n === undefined || !Number.isFinite(n) ? "∞" : fmtInt(n).replace("-", "−");

export const fmtD = fmtValue;

/** Cities of the path read so far (source first), from the arcs of a backtrack / route step. */
export function pathCities(step: Step, trace: Trace): string[] {
  const ids = step.pathArcs ?? [];
  const arcs = ids.map((id) => {
    for (const s of trace.steps) if (s.arc?.id === id) return s.arc;
    return Object.values(trace.prev).find((a) => a?.id === id);
  });
  const first = arcs[0];
  if (!first) return [];
  return [city(first.from), ...arcs.map((a) => city(a!.to))];
}

/** One plain sentence per step, using the vocabulary of the lecture. */
export function narrate(
  step: Step,
  trace: Trace,
  target: string,
  fmtD: (n: number | undefined) => string = fmtValue,
): string {
  const c = (id?: string) => (id ? city(id) : "");
  const arc = step.arc;
  switch (step.kind) {
    case "init":
      return trace.algorithm === "dijkstra"
        ? `Initialisation : d[${c(step.node)}] = 0, toutes les autres distances valent ∞. ${c(step.node)} entre dans la file de priorité.`
        : `Initialisation : d[${c(step.node)}] = 0, toutes les autres distances valent ∞. Bellman-Ford va balayer tous les arcs, au plus V − 1 = ${Object.keys(trace.dist).length - 1} fois.`;
    case "extract":
      return `On extrait ${c(step.node)} (d = ${fmtD(step.after)}), la plus petite clé du tas. Sa distance devient définitive : cadenas.${step.node === target ? " C'est la destination : son coût ne bougera plus." : ""}`;
    case "stale":
      return `Entrée périmée : ${c(step.node)} (${fmtD(step.before)}) sort du tas mais est déjà définitif. On l'ignore (suppression paresseuse).`;
    case "relax":
      return `Relâchement ${c(arc?.from)} → ${c(arc?.to)} : ${fmtD(step.after)} < ${fmtD(step.before)}, d[${c(step.node)}] s'améliore${trace.algorithm === "dijkstra" ? " et entre dans le tas" : ""}. π[${c(step.node)}] = ${c(arc?.from)}.`;
    case "no-improve":
      return `Arc ${c(arc?.from)} → ${c(arc?.to)} : ${fmtD(step.after)} n'est pas meilleur que ${fmtD(step.before)}. Rien ne change.`;
    case "blocked-settled":
      return step.after !== undefined && step.before !== undefined && step.after < step.before
        ? `Erreur de Dijkstra : par ${c(arc?.from)}, ${c(arc?.to)} coûterait ${fmtD(step.after)}, mieux que ${fmtD(step.before)}. Mais ${c(arc?.to)} est déjà sous cadenas : la valeur est ignorée. L'invariant suppose des poids positifs.`
        : `${c(arc?.to)} est déjà définitif (cadenas) : on ignore l'arc ${c(arc?.from)} → ${c(arc?.to)}, qui ne pourrait de toute façon pas l'améliorer.`;
    case "finish":
      return step.heap.length > 0
        ? `Arrêt anticipé : ${c(target)} vient d'être extrait, sa valeur ${fmtD(trace.dist[target])} est définitive. Inutile d'explorer le reste du graphe ; on remonte les π pour lire le chemin.`
        : `File vide : terminé. d[${c(target)}] = ${fmtD(trace.dist[target])}. On remonte les π pour lire le chemin.`;
    case "pass-start":
      return `Passe ${step.pass} : on balaie tous les arcs dans un ordre fixe.`;
    case "pass-end":
      return `Fin de la passe ${step.pass} : ${step.counters.improved} relâchements réussis depuis le début.`;
    case "early-stop":
      return `La passe ${step.pass} n'a rien changé : les distances sont stables, arrêt anticipé avant V − 1 passes.`;
    case "check":
      return `Passe de contrôle : si un arc peut encore être relâché après V − 1 passes, il existe un cycle de poids négatif.`;
    case "cycle":
      return `Cycle négatif détecté : ${(step.cycle ?? []).map(c).join(" → ")} → ${c(step.cycle?.[0])}. Chaque tour fait baisser le coût : il n'y a plus de plus court chemin.`;
    case "no-cycle":
      return `Aucun arc ne se relâche à la passe de contrôle : pas de cycle négatif. d[${c(target)}] = ${fmtD(trace.dist[target])}.`;
    case "backtrack":
      return `Lecture du chemin : π[${c(step.node)}] = ${c(arc?.from)}. On remonte de ${c(step.node)} vers ${c(arc?.from)} (arc de poids ${fmtD(arc?.weight)}).`;
    case "route":
      return `Chemin retenu, remis dans le sens du trajet : ${pathCities(step, trace).join(" → ")}. Coût total d[${c(target)}] = ${fmtD(trace.dist[target])}.`;
  }
}

/** Screen time of a step at speed 1 (ms). Important moments stay longer on screen. */
export function durationOf(step: Step, algo: Algo): number {
  switch (step.kind) {
    case "init":
      return 2200;
    case "extract":
      return 1900;
    case "stale":
      return 900;
    case "relax":
      return algo === "dijkstra" ? 1600 : 1000;
    case "no-improve":
      return algo === "dijkstra" ? 600 : 110;
    case "blocked-settled":
      return step.after! < step.before! ? 4200 : 450;
    case "pass-start":
      return 900;
    case "pass-end":
      return 1500;
    case "early-stop":
    case "check":
      return 1800;
    case "backtrack":
      return 1700;
    case "finish":
      return 2200;
    case "no-cycle":
      return 2600;
    case "cycle":
    case "route":
      return 0;
  }
}

/** Big steps for the "coarse" step mode. */
export const isMilestone = (step: Step) =>
  [
    "extract",
    "finish",
    "backtrack",
    "route",
    "pass-end",
    "early-stop",
    "check",
    "cycle",
    "no-cycle",
    "init",
  ].includes(step.kind) ||
  (step.kind === "blocked-settled" && step.after! < step.before!);
