// Live session for the whole app: polls the Live Client API every 2 s (or runs the demo simulator),
// keeps the last snapshot and saves a summary of every finished match to the local history.
// It lives above the pages, so the coach keeps working while the player looks at a guide.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { liveGameData } from "./api";
import { useGameData } from "./data";
import type { AllGameData } from "./live";
import { MatchRecorder } from "./matchRecord";
import { DemoMatch } from "./liveDemo";
import { saveLocalMatch } from "./storage";
import type { Role } from "../data/roles";

export type LiveSource = "none" | "game" | "demo";

export interface LiveSession {
  source: LiveSource;
  game: AllGameData | null;
  /** the match is over (or the game closed); `game` holds the last snapshot */
  finished: boolean;
  error: string | null;
  /** role chosen by the player when the game does not report positions */
  myRole: Role | null;
  setMyRole: (r: Role | null) => void;
  demoSpeed: number;
  setDemoSpeed: (n: number) => void;
  startDemo: (championId: string) => void;
  stop: () => void;
}

const LiveContext = createContext<LiveSession | null>(null);

export function useLive(): LiveSession {
  const s = useContext(LiveContext);
  if (!s) throw new Error("useLive outside LiveProvider");
  return s;
}

const POLL_MS = 2000;

export function LiveProvider({ children }: { children: ReactNode }) {
  const data = useGameData();
  const [source, setSource] = useState<LiveSource>("none");
  const [game, setGame] = useState<AllGameData | null>(null);
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [myRole, setMyRole] = useState<Role | null>(null);
  const [demoSpeed, setDemoSpeed] = useState(10);
  const demo = useRef<DemoMatch | null>(null);
  /** wall-clock start of the current match, used as its id */
  const startedAt = useRef<number | null>(null);
  const saved = useRef(false);
  const roleRef = useRef(myRole);
  roleRef.current = myRole;

  const recorder = useRef<MatchRecorder | null>(null);
  const save = useCallback(
    (g: AllGameData, isDemo: boolean) => {
      if (saved.current || !recorder.current) return;
      const match = recorder.current.finish(g, roleRef.current, isDemo, startedAt.current ?? Math.round(Date.now() / 1000));
      if (!match) return;
      saved.current = true;
      saveLocalMatch(match);
    },
    [],
  );

  const beginMatch = useCallback((g: AllGameData) => {
    startedAt.current = Math.round(Date.now() / 1000 - g.gameData.gameTime);
    saved.current = false;
    recorder.current = new MatchRecorder(data);
    setMyRole(null);
    setFinished(false);
  }, [data]);

  // Real game polling (paused while the demo runs).
  const lastReal = useRef<AllGameData | null>(null);
  useEffect(() => {
    if (source === "demo") return;
    let cancelled = false;
    let busy = false;
    const poll = async () => {
      if (busy) return;
      busy = true;
      try {
        const text = await liveGameData();
        if (cancelled) return;
        setError(null);
        const prev = lastReal.current;
        if (text === null) {
          // The game closed: keep the last snapshot on screen and save the match.
          if (prev) {
            save(prev, false);
            lastReal.current = null;
            setFinished(true);
          }
          return;
        }
        const g = JSON.parse(text) as AllGameData;
        if (!prev || g.gameData.gameTime < prev.gameData.gameTime) beginMatch(g);
        lastReal.current = g;
        recorder.current?.push(g, roleRef.current);
        setSource("game");
        setGame(g);
        if (g.events?.Events?.some((e) => e.EventName === "GameEnd")) {
          save(g, false);
          setFinished(true);
        }
      } catch (e) {
        if (!cancelled) setError(String(e));
      } finally {
        busy = false;
      }
    };
    poll();
    const id = setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [source, save, beginMatch]);

  // Demo ticks: one real second = `demoSpeed` game seconds.
  useEffect(() => {
    if (source !== "demo") return;
    const id = setInterval(() => {
      const d = demo.current;
      if (!d) return;
      d.advance(demoSpeed);
      const g = d.snapshot();
      recorder.current?.push(g, roleRef.current);
      setGame(g);
      if (d.isOver) {
        save(g, true);
        setFinished(true);
        clearInterval(id);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [source, demoSpeed, save]);

  const startDemo = useCallback(
    (championId: string) => {
      const d = new DemoMatch(data, championId);
      demo.current = d;
      const g = d.snapshot();
      beginMatch(g);
      setGame(g);
      setSource("demo");
    },
    [data, beginMatch],
  );

  const stop = useCallback(() => {
    demo.current = null;
    lastReal.current = null;
    setGame(null);
    setFinished(false);
    setSource("none");
  }, []);

  const value = useMemo(
    () => ({ source, game, finished, error, myRole, setMyRole, demoSpeed, setDemoSpeed, startDemo, stop }),
    [source, game, finished, error, myRole, demoSpeed, startDemo, stop],
  );
  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
}
