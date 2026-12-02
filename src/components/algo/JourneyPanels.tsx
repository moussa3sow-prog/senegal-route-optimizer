import {
  AlertTriangle,
  Clock,
  FastForward,
  Flag,
  Pause,
  Play,
  RotateCcw,
  Route,
  StepForward,
  Timer,
} from "lucide-react";

import { fmtFcfa } from "@/lib/routing";

import { clock, DEPART, fmtMin, roadName, type Journey } from "./journey";
import { DistTable, HeapTree } from "./Panels";
import { city, narrate } from "./scenario";

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
      {children}
    </h2>
  );
}

const PHASE_LABEL: Record<Journey["phase"], string> = {
  ready: "Prêt au départ",
  driving: "En route",
  alert: "Alerte trafic",
  recompute: "Recalcul Dijkstra",
  racing: "Course : recalculé contre fantôme",
  done: "Arrivés",
};

export function JourneyPanel({ journey }: { journey: Journey }) {
  const { sc, phase, now, log } = journey;
  const after = phase === "racing" || phase === "done";
  const fromIdx = sc.plan0.nodes.indexOf(sc.decision.node);
  const gain = sc.ghost.arrival - sc.real.arrival;
  const costGap = sc.ghost.arrival > 0 ? sc.cost.ghost - sc.cost.real : 0;

  return (
    <div className="space-y-5">
      <div className="space-y-3 rounded-xl border border-border p-3">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${phase === "alert" ? "bg-destructive/10 text-destructive" : phase === "recompute" ? "bg-primary-soft text-primary" : "bg-muted text-muted-foreground"}`}
          >
            {PHASE_LABEL[phase]}
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono text-2xl font-bold tabular-nums">
            <Clock className="size-5 text-muted-foreground" />
            {clock(now)}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-[width]"
            style={{ width: `${Math.min(100, journey.progress * 100)}%` }}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {journey.playing ? (
            <button
              type="button"
              onClick={() => journey.setPlaying(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
            >
              <Pause className="size-4" /> Pause
            </button>
          ) : (
            <button
              type="button"
              onClick={journey.start}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
            >
              <Play className="size-4" />{" "}
              {phase === "ready" ? "Départ" : phase === "done" ? "Rejouer" : "Reprendre"}
            </button>
          )}
          <button
            type="button"
            onClick={journey.stepNext}
            className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary-soft px-3 py-2 text-sm font-semibold text-primary hover:bg-primary/15"
            title="Avance jusqu'à l'événement suivant, puis s'arrête · touche N"
          >
            <StepForward className="size-4" /> Suivant
          </button>
          <button
            type="button"
            onClick={journey.skipToIncident}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
            title="Avance l'horloge juste avant l'alerte · touche A"
          >
            <FastForward className="size-4" /> Aller à l'alerte
          </button>
          <button
            type="button"
            onClick={journey.reset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
            title="Recommencer · touche Origine"
          >
            <RotateCcw className="size-4" /> Recommencer
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <SectionTitle>Plan du camion · Dijkstra, critère durée</SectionTitle>
        <div
          className={`rounded-lg border p-2.5 text-xs ${after ? "border-border text-muted-foreground" : "border-primary/40 bg-primary-soft/40"}`}
        >
          <p className="font-semibold text-foreground">
            {after ? "Plan initial (abandonné)" : "Plan initial"} · arrivée prévue{" "}
            {clock(sc.original.arrival)}
          </p>
          <p className="mt-0.5">
            {sc.plan0.edgeIds.map((id, i) => `${city(sc.plan0.nodes[i]!)} › `).join("") +
              city(sc.destination)}
          </p>
        </div>
        {after && (
          <div className="rounded-lg border border-primary/40 bg-primary-soft/40 p-2.5 text-xs">
            <p className="font-semibold">
              Nouveau plan depuis {city(sc.decision.node)} · arrivée prévue {clock(sc.real.arrival)}
            </p>
            <p className="mt-0.5">{sc.plan1.nodes.slice(fromIdx).map(city).join(" › ")}</p>
          </div>
        )}
      </div>

      {phase === "recompute" && journey.recomputeStep && (
        <>
          <div className="space-y-2">
            <SectionTitle>
              Dijkstra relancé depuis {city(sc.decision.node)} · tas binaire
            </SectionTitle>
            <HeapTree
              step={journey.recomputeStep}
              popped={
                journey.recomputeStep.kind === "extract"
                  ? (journey.recomputeStep.node ?? null)
                  : null
              }
              fmt={fmtMin}
            />
          </div>
          <div className="space-y-2">
            <SectionTitle>
              Tableau d[u] / π[u] · durées depuis {city(sc.decision.node)}
            </SectionTitle>
            <DistTable
              steps={journey.steps1}
              index={Math.min(journey.stepIndex, journey.steps1.length - 1)}
              algo="dijkstra"
              target={sc.destination}
              fmt={fmtMin}
              unit="durée"
            />
          </div>
        </>
      )}

      {after && (
        <div className="space-y-2 rounded-xl border border-border p-3">
          <SectionTitle>Bilan de la course</SectionTitle>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[11px] text-muted-foreground">
                <th className="py-1 font-semibold" />
                <th className="py-1 font-semibold">Recalculé</th>
                <th className="py-1 font-semibold">Fantôme</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              <tr className="border-t border-border/60">
                <td className="py-1.5 font-sans text-muted-foreground">Arrivée</td>
                <td className="py-1.5 font-semibold text-success">{clock(sc.real.arrival)}</td>
                <td className="py-1.5">
                  {phase === "done" || now >= sc.ghost.arrival
                    ? clock(sc.ghost.arrival)
                    : `≥ ${clock(now)}`}
                </td>
              </tr>
              <tr className="border-t border-border/60">
                <td className="py-1.5 font-sans text-muted-foreground">Durée totale</td>
                <td className="py-1.5">{fmtMin(sc.real.arrival - DEPART)}</td>
                <td className="py-1.5">{fmtMin(sc.ghost.arrival - DEPART)}</td>
              </tr>
              <tr className="border-t border-border/60">
                <td className="py-1.5 font-sans text-muted-foreground">Distance</td>
                <td className="py-1.5">{sc.km.real.toFixed(1).replace(".", ",")} km</td>
                <td className="py-1.5">{sc.km.ghost.toFixed(1).replace(".", ",")} km</td>
              </tr>
              <tr className="border-t border-border/60">
                <td className="py-1.5 font-sans text-muted-foreground">
                  Coût (transport + péages)
                </td>
                <td className="py-1.5">{fmtFcfa(sc.cost.real)}</td>
                <td className="py-1.5">{fmtFcfa(sc.cost.ghost)}</td>
              </tr>
            </tbody>
          </table>
          {phase === "done" && (
            <p className="rounded-lg bg-success-soft p-2.5 text-xs text-success">
              <span className="font-semibold">Recalculer fait gagner {fmtMin(gain)}</span>
              {costGap > 0
                ? ` et ${fmtFcfa(costGap)}`
                : costGap < 0
                  ? `, pour ${fmtFcfa(-costGap)} de plus : la nationale est plus longue de ${(sc.km.real - sc.km.ghost).toFixed(1).replace(".", ",")} km. Le critère était la durée ; avec un coût horaire du camion, l'écart serait largement en faveur du recalcul`
                  : ""}
              . Le fantôme a attendu {fmtMin(sc.decision.wait)} devant l'accident.
            </p>
          )}
        </div>
      )}

      <div className="space-y-2">
        <SectionTitle>Journal de bord</SectionTitle>
        <ol className="space-y-1.5">
          {log.map((l, i) => (
            <li key={i} className="flex gap-2 text-xs">
              <span className="w-[3.75rem] shrink-0 whitespace-nowrap font-mono text-muted-foreground">
                {clock(l.at)}
              </span>
              <span
                className={`flex gap-1.5 ${l.tone === "alert" ? "font-medium text-destructive" : l.tone === "algo" ? "text-primary" : l.tone === "done" ? "text-success" : ""}`}
              >
                {l.tone === "alert" ? (
                  <AlertTriangle className="mt-px size-3.5 shrink-0" />
                ) : l.tone === "algo" ? (
                  <Route className="mt-px size-3.5 shrink-0" />
                ) : l.tone === "done" ? (
                  <Flag className="mt-px size-3.5 shrink-0" />
                ) : (
                  <Timer className="mt-px size-3.5 shrink-0 text-muted-foreground" />
                )}
                <span>{l.text}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div className="space-y-1.5 rounded-xl bg-muted p-3 text-xs leading-relaxed">
        <SectionTitle>Pourquoi le recalcul est exact</SectionTitle>
        <p>
          Recalculer depuis le prochain sommet donne le meilleur trajet pour la suite : un
          sous-chemin d'un plus court chemin est lui-même un plus court chemin (principe
          d'optimalité de Bellman). L'autoroute bloquée n'est pas retirée du graphe : son poids
          devient l'attente restante plus le trajet. Comme elle part du sommet de décision, ce poids
          est exact.
        </p>
        <p>
          Avec des durées qui dépendent de l'heure, Dijkstra reste correct tant que partir plus tard
          ne fait jamais arriver plus tôt (propriété FIFO), ce qui est le cas d'un bouchon ou d'une
          route bloquée.
        </p>
      </div>
    </div>
  );
}

/** The sentence at the bottom of the map: what is happening right now. */
export function journeySentence(journey: Journey): string {
  const { sc, phase, now } = journey;
  switch (phase) {
    case "ready":
      return `${clock(DEPART)} · Dijkstra (critère durée) a choisi le plan le plus rapide : ${sc.plan0.nodes.map(city).join(" › ")}, arrivée prévue ${clock(sc.original.arrival)}. Espace pour partir.`;
    case "driving":
      return `${clock(now)} · En route sur le plan initial, arrivée prévue ${clock(sc.original.arrival)}.`;
    case "alert":
      return `${clock(now)} · Accident sur l'${roadName(sc.incident.road)} entre ${city(sc.incident.from)} et ${city(sc.incident.to)} : voies bloquées jusqu'à ${clock(sc.incident.until)}. Pas de demi-tour : on décidera à ${city(sc.decision.node)}.`;
    case "recompute":
      return journey.recomputeStep
        ? narrate(journey.recomputeStep, sc.trace1, sc.destination, fmtMin)
        : "";
    case "racing":
      return now < sc.real.arrival
        ? `${clock(now)} · Nouveau plan par ${sc.plan1.nodes.slice(sc.plan0.nodes.indexOf(sc.decision.node)).map(city).join(" › ")}. Le fantôme garde l'ancien plan et attend la réouverture.`
        : `${clock(now)} · ${city(sc.destination)} atteint à ${clock(sc.real.arrival)}. Le fantôme attend toujours devant l'accident.`;
    case "done":
      return `Arrivée ${clock(sc.real.arrival)} avec recalcul, ${clock(sc.ghost.arrival)} sans : ${fmtMin(sc.ghost.arrival - sc.real.arrival)} gagnées par un seul nouveau Dijkstra.`;
  }
}
