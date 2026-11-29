// Small user state persisted in localStorage: favorites, quiz records, learning plan progress.
// Every component that uses the same key sees updates immediately.

import { useCallback, useSyncExternalStore } from "react";
import { LEARNING_PLAN } from "../data/learn/plan";

const PREFIX = "lolstats:";
const listeners = new Map<string, Set<() => void>>();
const cache = new Map<string, unknown>();

function read<T>(key: string, fallback: T): T {
  if (cache.has(key)) return cache.get(key) as T;
  let value = fallback;
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw !== null) value = JSON.parse(raw) as T;
  } catch {
    // broken JSON or storage disabled: use the default
  }
  cache.set(key, value);
  return value;
}

function write<T>(key: string, value: T) {
  cache.set(key, value);
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // storage full or disabled: keep the value in memory for this session
  }
  listeners.get(key)?.forEach((l) => l());
}

export function useStored<T>(key: string, fallback: T): [T, (next: T | ((prev: T) => T)) => void] {
  const subscribe = useCallback(
    (cb: () => void) => {
      let set = listeners.get(key);
      if (!set) listeners.set(key, (set = new Set()));
      set.add(cb);
      return () => set!.delete(cb);
    },
    [key],
  );
  const value = useSyncExternalStore(subscribe, () => read(key, fallback));
  const setValue = useCallback(
    (next: T | ((prev: T) => T)) => {
      const prev = read(key, fallback);
      write(key, typeof next === "function" ? (next as (p: T) => T)(prev) : next);
    },
    // fallback is a constant at every call site
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return [value, setValue];
}

const EMPTY: string[] = [];

export function useFavorites() {
  const [favorites, setFavorites] = useStored<string[]>("favorites", EMPTY);
  const toggle = useCallback(
    (id: string) => setFavorites((prev) => (prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id])),
    [setFavorites],
  );
  return { favorites, isFavorite: (id: string) => favorites.includes(id), toggle };
}

const STEP_IDS = new Set(LEARNING_PLAN.flatMap((s) => s.steps.map((st) => st.id)));

/** Learning plan checkboxes. */
export function usePlanProgress() {
  const [done, setDone] = useStored<string[]>("learning-plan", EMPTY);
  const toggle = useCallback(
    (id: string) => setDone((prev) => (prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id])),
    [setDone],
  );
  return { done, toggle, count: done.filter((id) => STEP_IDS.has(id)).length };
}

export interface QuizRecord {
  best: number;
  played: number;
  correct: number;
}

const NO_RECORDS: Record<string, QuizRecord> = {};

/** Best streak and totals per quiz. */
export function useQuizRecords() {
  return useStored<Record<string, QuizRecord>>("quiz-records", NO_RECORDS);
}

/** A finished match seen by the live coach (real or demo). Stage 7 statistics read these too. */
export interface LocalMatch {
  /** unique per match */
  id: string;
  /** ISO date of the end of the match */
  date: string;
  demo: boolean;
  champion: string;
  role: string | null;
  result: "win" | "lose" | null;
  kills: number;
  deaths: number;
  assists: number;
  cs: number;
  wardScore: number;
  duration: number;
  items: string[];
  // Details for the post-game breakdown (missing in matches saved by older versions).
  opponent?: string | null;
  allies?: string[];
  enemies?: string[];
  teamKills?: number;
  netWorth?: number;
  timeline?: MatchSample[];
  /** completed legendary items and boots */
  buys?: { t: number; id: string }[];
  marks?: MatchMark[];
}

export interface MatchSample {
  /** game time, seconds */
  t: number;
  cs: number;
  /** own items + gold in the pocket */
  nw: number;
  lvl: number;
  /** our team's item gold minus the enemy team's, as seen in the scoreboard */
  diff: number;
  oppCs: number | null;
}

export interface MatchMark {
  t: number;
  k: "kill" | "death" | "assist" | "dragon" | "baron" | "herald" | "grubs" | "turret" | "inhib";
  /** objectives: taken by our team */
  ally?: boolean;
  /** kills/deaths: the other champion (Data Dragon id), or "turret" */
  by?: string;
}

const NO_MATCHES: LocalMatch[] = [];
const HISTORY_KEY = "live-history";
const HISTORY_MAX = 100;

export function saveLocalMatch(m: LocalMatch) {
  const prev = read<LocalMatch[]>(HISTORY_KEY, NO_MATCHES);
  if (prev.some((p) => p.id === m.id)) return;
  write(HISTORY_KEY, [m, ...prev].slice(0, HISTORY_MAX));
}

export function useLocalHistory() {
  return useStored<LocalMatch[]>(HISTORY_KEY, NO_MATCHES);
}
