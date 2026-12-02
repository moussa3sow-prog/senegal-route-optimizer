import { useCallback, useEffect, useState } from "react";

import type { Step } from "@/lib/trace";

/**
 * One clock for every animation: the screen shows `steps[index]` and nothing else.
 * Play, pause, step, jump and rewind are just changes of `index`, so all views stay in sync.
 */
export function usePlayer(
  steps: Step[],
  durationOf: (step: Step) => number,
  isMilestone: (step: Step) => boolean,
  resetKey: string,
) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  // "Next" mode: play at the normal pace, then stop by itself at the next milestone (one iteration).
  const [untilMilestone, setUntilMilestone] = useState(false);

  useEffect(() => {
    setIndex(0);
    setPlaying(false);
    setUntilMilestone(false);
  }, [resetKey]);

  const last = steps.length - 1;
  const clamped = Math.min(index, last);

  useEffect(() => {
    if (!playing) return;
    if (clamped >= last) {
      setPlaying(false);
      return;
    }
    const step = steps[clamped];
    const wait = Math.max(30, (step ? durationOf(step) : 300) / speed);
    const timer = setTimeout(() => {
      const nextIndex = Math.min(clamped + 1, last);
      setIndex(nextIndex);
      if (untilMilestone && isMilestone(steps[nextIndex]!)) {
        setPlaying(false);
        setUntilMilestone(false);
      }
    }, wait);
    return () => clearTimeout(timer);
  }, [playing, clamped, last, speed, steps, durationOf, untilMilestone, isMilestone]);

  /** Plays the next iteration (Dijkstra: one extraction and its relaxations; Bellman-Ford: one pass), then stops. */
  const playStep = useCallback(() => {
    if (clamped >= last) return;
    setUntilMilestone(true);
    setPlaying(true);
  }, [clamped, last]);

  const go = useCallback((i: number) => setIndex(Math.max(0, Math.min(i, last))), [last]);
  const next = useCallback(
    (coarse = false) => {
      setPlaying(false);
      setIndex((i) => {
        if (!coarse) return Math.min(i + 1, last);
        for (let j = i + 1; j <= last; j++) if (isMilestone(steps[j]!)) return j;
        return last;
      });
    },
    [last, steps, isMilestone],
  );
  const prev = useCallback(
    (coarse = false) => {
      setPlaying(false);
      setIndex((i) => {
        if (!coarse) return Math.max(i - 1, 0);
        for (let j = i - 1; j >= 0; j--) if (isMilestone(steps[j]!)) return j;
        return 0;
      });
    },
    [steps, isMilestone],
  );
  const toggle = useCallback(() => {
    setUntilMilestone(false);
    setPlaying((p) => {
      if (!p && clamped >= last) setIndex(0);
      return !p;
    });
  }, [clamped, last]);

  return {
    index: clamped,
    step: steps[clamped]!,
    playing,
    stepping: playing && untilMilestone,
    setPlaying,
    toggle,
    playStep,
    next,
    prev,
    go,
    speed,
    setSpeed,
    last,
  };
}
