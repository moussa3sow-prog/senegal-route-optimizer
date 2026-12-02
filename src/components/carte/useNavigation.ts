import { useCallback, useEffect, useMemo, useState } from "react";

import type { Vehicle } from "@/data/network";
import { decisionAt, type Candidate, type Criterion, type Leg } from "@/lib/routing";

export type NavState = {
  /** Vertices reached so far; the last one is where the truck stands or the start of the leg being driven. */
  visited: string[];
  legs: Leg[];
  phase: "decision" | "driving" | "arrived";
  /** Road (edge id) picked by hand at the current vertex, instead of Dijkstra's choice. Keyed by road, not by city, so two parallel roads stay distinct. */
  override: string | null;
  current: Candidate | null;
  t: number;
  paused: boolean;
};

export const SPEEDS = [
  { value: 0.5, label: "Lent" },
  { value: 1, label: "Normal" },
  { value: 2.5, label: "Rapide" },
] as const;

/** Screen time per kilometre at normal speed: Dakar → Kaolack (about 206 km) takes close to a minute of driving. */
const MS_PER_KM = 260;
export const AUTO_DELAY_S = 8;

/** Live navigation: at each vertex the ways out are recomputed with Dijkstra, then the truck drives the chosen leg. */
export function useNavigation(input: { destination: string; criterion: Criterion; vehicle: Vehicle; active: readonly string[] }) {
  const { destination, criterion, vehicle, active } = input;
  const [nav, setNav] = useState<NavState | null>(null);
  const [speed, setSpeed] = useState<number>(1);
  const [auto, setAuto] = useState(false);

  const node = nav?.visited[nav.visited.length - 1];
  const deciding = nav?.phase === "decision";
  const visitedKey = nav?.visited.join(">") ?? "";

  const candidates = useMemo(
    () =>
      deciding && node
        ? decisionAt({ node, destination, visited: visitedKey.split(">").slice(0, -1), criterion, vehicle, active })
        : [],
    [deciding, node, visitedKey, destination, criterion, vehicle, active],
  );
  const open = candidates.filter((c) => c.total !== null);
  const best = open[0] ?? null;
  const chosen = open.find((c) => c.edgeId === nav?.override) ?? best;

  const start = useCallback(
    (origin: string) =>
      setNav({ visited: [origin], legs: [], phase: origin === destination ? "arrived" : "decision", override: null, current: null, t: 0, paused: false }),
    [destination],
  );
  const stop = useCallback(() => setNav(null), []);
  const choose = useCallback((edgeId: string) => setNav((n) => (n && n.phase === "decision" ? { ...n, override: edgeId } : n)), []);
  const togglePause = useCallback(() => setNav((n) => (n ? { ...n, paused: !n.paused } : n)), []);
  const go = useCallback(() => {
    if (!chosen) return;
    setNav((n) => (n && n.phase === "decision" ? { ...n, phase: "driving", current: chosen, t: 0, override: null, paused: false } : n));
  }, [chosen]);

  const driving = nav?.phase === "driving" && !nav.paused;
  const legKm = nav?.current?.leg.km ?? 0;
  useEffect(() => {
    if (!driving) return;
    const duration = Math.max(legKm, 1) * (MS_PER_KM / speed);
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const delta = now - last;
      last = now;
      setNav((n) => (n && n.phase === "driving" ? { ...n, t: Math.min(1, n.t + delta / duration) } : n));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [driving, legKm, speed]);

  const reached = nav?.phase === "driving" && nav.t >= 1;
  useEffect(() => {
    if (!reached) return;
    setNav((n) => {
      if (!n || n.phase !== "driving" || !n.current || n.t < 1) return n;
      const to = n.current.to;
      return { ...n, visited: [...n.visited, to], legs: [...n.legs, n.current.leg], phase: to === destination ? "arrived" : "decision", current: null, t: 0 };
    });
  }, [reached, destination]);

  const chosenTo = chosen?.edgeId;
  useEffect(() => {
    if (!auto || !deciding || !chosenTo) return;
    const timer = setTimeout(go, AUTO_DELAY_S * 1000);
    return () => clearTimeout(timer);
  }, [auto, deciding, chosenTo, visitedKey, go]);

  return { nav, candidates, best, chosen, start, stop, choose, go, togglePause, speed, setSpeed, auto, setAuto };
}

export type Navigation = ReturnType<typeof useNavigation>;
