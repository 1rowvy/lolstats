// League client (LCU) session for the whole app: connection, game phase and the champion select.
// Polls the client through Rust (read-only allowlist) or runs the champion select demo.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { lcuGet } from "./api";
import { useGameData } from "./data";
import { DEMO_CS_LENGTH, demoChampionFor, demoSession, type ChampSelectSession, type CurrentSummoner } from "./champSelect";
import { useLive } from "./liveSession";
import type { Role } from "../data/roles";

export interface ClientSession {
  connected: boolean;
  summoner: CurrentSummoner | null;
  /** gameflow phase, see PHASE_NAMES */
  phase: string | null;
  session: ChampSelectSession | null;
  demo: boolean;
  error: string | null;
  /** role chosen by hand when the game does not assign positions */
  myRole: Role | null;
  setMyRole: (r: Role | null) => void;
  startDemo: (role: Role) => void;
  stopDemo: () => void;
}

const ClientContext = createContext<ClientSession | null>(null);

export function useClient(): ClientSession {
  const s = useContext(ClientContext);
  if (!s) throw new Error("useClient outside ClientProvider");
  return s;
}

const POLL_MS = 1500;

export function ClientProvider({ children }: { children: ReactNode }) {
  const data = useGameData();
  const live = useLive();
  const [connected, setConnected] = useState(false);
  const [summoner, setSummoner] = useState<CurrentSummoner | null>(null);
  const [phase, setPhase] = useState<string | null>(null);
  const [session, setSession] = useState<ChampSelectSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [myRole, setMyRole] = useState<Role | null>(null);
  const [demo, setDemo] = useState<{ role: Role; champion: string; start: number } | null>(null);
  const startLiveDemo = useRef(live.startDemo);
  startLiveDemo.current = live.startDemo;

  // Real client polling (paused during the demo).
  useEffect(() => {
    if (demo) return;
    let cancelled = false;
    let busy = false;
    let haveSummoner = false;
    const poll = async () => {
      if (busy) return;
      busy = true;
      try {
        const p = await lcuGet("phase");
        if (cancelled) return;
        setError(null);
        setConnected(p.connected);
        if (!p.connected) {
          haveSummoner = false;
          setSummoner(null);
          setPhase(null);
          setSession(null);
          return;
        }
        const ph = p.body ? (JSON.parse(p.body) as string) : null;
        setPhase(ph);
        if (!haveSummoner) {
          const s = await lcuGet("summoner");
          if (s.body && !cancelled) {
            setSummoner(JSON.parse(s.body));
            haveSummoner = true;
          }
        }
        if (ph === "ChampSelect") {
          const cs = await lcuGet("champselect");
          if (!cancelled) setSession(cs.body ? JSON.parse(cs.body) : null);
        } else {
          setSession(null);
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
  }, [demo]);

  // Demo: a scripted draft, then the live demo match with the same champion.
  useEffect(() => {
    if (!demo) return;
    const tick = () => {
      const t = (Date.now() - demo.start) / 1000;
      if (t >= DEMO_CS_LENGTH) {
        setDemo(null);
        setSession(null);
        setPhase("InProgress");
        startLiveDemo.current(demo.champion);
        return;
      }
      setPhase("ChampSelect");
      setSession(demoSession(data, demo.role, demo.champion, t));
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [demo, data]);

  // A new champion select starts with the role reported by the game.
  const inSelect = phase === "ChampSelect";
  useEffect(() => {
    if (!inSelect) setMyRole(null);
  }, [inSelect]);

  const startDemo = useCallback(
    (role: Role) => {
      setMyRole(null);
      setDemo({ role, champion: demoChampionFor(data, role), start: Date.now() });
    },
    [data],
  );
  const stopDemo = useCallback(() => {
    setDemo(null);
    setSession(null);
    setPhase(null);
  }, []);

  const value = useMemo(
    () => ({ connected, summoner, phase, session, demo: !!demo, error, myRole, setMyRole, startDemo, stopDemo }),
    [connected, summoner, phase, session, demo, error, myRole, startDemo, stopDemo],
  );
  return <ClientContext.Provider value={value}>{children}</ClientContext.Provider>;
}
