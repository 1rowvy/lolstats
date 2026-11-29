// Champion select: the LCU session turned into a model, plus a demo simulator in the same shape.
// We only use what the player sees in the client: ally picks and hovers, enemy picks once locked, bans.
// Player names are never read or shown (ranked champion select hides them on purpose).

import type { Champion } from "./ddragon";
import type { GameData } from "./data";
import { championRoles, fillRoles, type Role } from "../data/roles";
import { HAND_GUIDES } from "../data/champions";

// ---------------------------------------------------------------------------------------------
// Raw LCU shapes (only the fields we use)
// ---------------------------------------------------------------------------------------------

export interface CsPlayer {
  cellId: number;
  /** 0 until hovered (allies) or locked (enemies) */
  championId: number;
  /** pre-declared pick in the planning phase (allies only) */
  championPickIntent?: number;
  /** top, jungle, middle, bottom, utility, or "" in blind pick */
  assignedPosition?: string;
}

export interface CsAction {
  actorCellId: number;
  championId: number;
  completed: boolean;
  isInProgress: boolean;
  type: string;
}

export interface ChampSelectSession {
  localPlayerCellId: number;
  myTeam: CsPlayer[];
  theirTeam: CsPlayer[];
  actions?: CsAction[][];
  timer?: { phase: string; adjustedTimeLeftInPhase: number };
  isSpectating?: boolean;
}

export interface CurrentSummoner {
  gameName?: string;
  tagLine?: string;
  displayName?: string;
  summonerLevel?: number;
}

/** Values of `/lol-gameflow/v1/gameflow-phase`. */
export const PHASE_NAMES: Record<string, string> = {
  None: "в главном меню",
  Lobby: "в лобби",
  Matchmaking: "ищет игру",
  CheckedIntoTournament: "в турнире",
  ReadyCheck: "игра найдена: прими её",
  ChampSelect: "выбор чемпиона",
  GameStart: "игра загружается",
  InProgress: "идёт матч",
  Reconnect: "можно переподключиться к матчу",
  WaitingForStats: "ждёт итоги матча",
  PreEndOfGame: "матч завершается",
  EndOfGame: "матч завершён",
};

export const TIMER_PHASES: Record<string, string> = {
  PLANNING: "Объявление чемпионов",
  BAN_PICK: "Баны и выбор",
  FINALIZATION: "Подготовка: руны и заклинания",
  GAME_STARTING: "Игра начинается",
};

// ---------------------------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------------------------

export interface CsSlot {
  champ: Champion | null;
  role: Role | null;
  me: boolean;
  /** the champion is hovered or declared, not locked yet */
  hovering: boolean;
  /** this player is picking right now */
  picking: boolean;
}

export interface CsModel {
  me: CsSlot;
  allies: CsSlot[];
  enemies: CsSlot[];
  bans: Champion[];
  /** enemy lane opponent, when it can be guessed */
  opponent: Champion | null;
  timerPhase: string;
  timeLeft: number;
  /** true when the game reports positions (draft / ranked) */
  positions: boolean;
}

const POSITIONS: Record<string, Role> = { top: "top", jungle: "jungle", middle: "mid", bottom: "bot", utility: "support" };

function byKey(data: GameData, key: number): Champion | null {
  if (!key) return null;
  const k = String(key);
  return data.championList.find((c) => c.key === k) ?? null;
}

export function buildCsModel(data: GameData, s: ChampSelectSession, roleOverride?: Role | null): CsModel | null {
  const meCell = s.localPlayerCellId;
  if (s.isSpectating || !s.myTeam.some((p) => p.cellId === meCell)) return null;
  const actions = (s.actions ?? []).flat();
  const pickAction = (cell: number) => actions.filter((a) => a.actorCellId === cell && a.type === "pick");
  const locked = (cell: number) => {
    const list = pickAction(cell);
    // Without actions (some modes) a set championId means a pick.
    return list.length ? list.some((a) => a.completed) : true;
  };

  const allyChamps = s.myTeam.map((p) => byKey(data, p.championId || p.championPickIntent || 0));
  const allyRoles = fillRoles(
    allyChamps,
    s.myTeam.map((p) => POSITIONS[p.assignedPosition ?? ""] ?? null),
  );
  const allies: CsSlot[] = s.myTeam.map((p, i) => ({
    champ: allyChamps[i],
    role: allyRoles[i],
    me: p.cellId === meCell,
    hovering: !!allyChamps[i] && !locked(p.cellId),
    picking: pickAction(p.cellId).some((a) => a.isInProgress && !a.completed),
  }));
  const me = allies.find((a) => a.me)!;
  if (roleOverride) me.role = roleOverride;

  // Enemies: only locked picks, exactly what the client shows.
  const enemyChamps = s.theirTeam.map((p) => (locked(p.cellId) ? byKey(data, p.championId) : null));
  const enemyRoles = fillRoles(
    enemyChamps,
    s.theirTeam.map((p) => POSITIONS[p.assignedPosition ?? ""] ?? null),
  );
  const enemies: CsSlot[] = s.theirTeam.map((p, i) => ({
    champ: enemyChamps[i],
    role: enemyRoles[i],
    me: false,
    hovering: false,
    picking: pickAction(p.cellId).some((a) => a.isInProgress && !a.completed),
  }));

  const bans = actions
    .filter((a) => a.type === "ban" && a.completed)
    .map((a) => byKey(data, a.championId))
    .filter((c): c is Champion => !!c);

  return {
    me,
    allies,
    enemies,
    bans,
    opponent: (me.role && enemies.find((e) => e.champ && e.role === me.role)?.champ) || null,
    timerPhase: s.timer?.phase ?? "",
    timeLeft: Math.max(0, Math.round((s.timer?.adjustedTimeLeftInPhase ?? 0) / 1000)),
    positions: s.myTeam.some((p) => !!p.assignedPosition),
  };
}

// ---------------------------------------------------------------------------------------------
// Demo
// ---------------------------------------------------------------------------------------------

const DEMO_ALLIES: Record<Role, string> = { top: "Garen", jungle: "Amumu", mid: "Annie", bot: "MissFortune", support: "Leona" };
const DEMO_ENEMIES: Record<Role, string> = { top: "Darius", jungle: "Warwick", mid: "Lux", bot: "Caitlyn", support: "Soraka" };
const DEMO_BANS = ["Yasuo", "Zed", "Teemo", "Blitzcrank", "Morgana", "Vayne"];
const DEMO_ROLE_ORDER: Role[] = ["top", "jungle", "mid", "bot", "support"];
const POSITION_OUT: Record<Role, string> = { top: "top", jungle: "jungle", mid: "middle", bot: "bottom", support: "utility" };

/** Total length of the demo champion select in seconds. */
export const DEMO_CS_LENGTH = 50;

/** Champion the demo player hovers for a role: the first hand-written guide of that role. */
export function demoChampionFor(data: GameData, role: Role): string {
  return Object.keys(HAND_GUIDES).find((id) => data.champions[id] && championRoles(id)[0] === role) ?? DEMO_ALLIES[role];
}

/**
 * Snapshot of a scripted draft `t` seconds in: bans, then picks alternating between the teams.
 * The demo player is the third pick of their team, hovers at the start of their turn and locks a bit later.
 */
export function demoSession(data: GameData, myRole: Role, myChampion: string, t: number): ChampSelectSession {
  const key = (id: string) => Number(data.champions[id]?.key ?? 0);
  const roles = [...DEMO_ROLE_ORDER.filter((r) => r !== myRole)];
  roles.splice(2, 0, myRole);
  const allyIds = roles.map((r) => (r === myRole ? myChampion : DEMO_ALLIES[r] === myChampion ? "Malphite" : DEMO_ALLIES[r]));
  const enemyIds = DEMO_ROLE_ORDER.map((r) => (DEMO_ENEMIES[r] === myChampion ? "Ahri" : DEMO_ENEMIES[r]));

  // Pick turns: [team, index, start time]. Hover lasts 3 s before the lock.
  const turns: [0 | 1, number, number][] = [];
  for (let i = 0; i < 5; i++) {
    turns.push([0, i, 10 + i * 6], [1, i, 13 + i * 6]);
  }
  const myTurn = turns.find(([team, i]) => team === 0 && i === 2)!;
  myTurn[2] = 20; // a little more time for the demo player

  const actions: CsAction[] = DEMO_BANS.map((id, i) => ({
    actorCellId: i < 3 ? i : 5 + i - 3,
    championId: key(id),
    completed: t >= 3 + i,
    isInProgress: t >= 2 + i && t < 3 + i,
    type: "ban",
  }));
  const team = (side: 0 | 1, ids: string[], posRoles: Role[]): CsPlayer[] =>
    ids.map((id, i) => {
      const cell = side * 5 + i;
      const [, , start] = turns.find(([s, idx]) => s === side && idx === i)!;
      const lockAt = start + (side === 0 && i === 2 ? 8 : 3);
      const hovered = t >= start;
      // Enemy hovers are hidden in the client, so the demo does not expose them either.
      actions.push({ actorCellId: cell, championId: hovered && (side === 0 || t >= lockAt) ? key(id) : 0, completed: t >= lockAt, isInProgress: hovered && t < lockAt, type: "pick" });
      return {
        cellId: cell,
        championId: side === 1 && t < lockAt ? 0 : hovered ? key(id) : 0,
        championPickIntent: side === 0 && t < start && i === 2 && t >= 5 ? key(id) : 0,
        assignedPosition: POSITION_OUT[posRoles[i]],
      };
    });

  const phase = t < 10 ? "PLANNING" : t < 42 ? "BAN_PICK" : "FINALIZATION";
  const phaseEnd = phase === "PLANNING" ? 10 : phase === "BAN_PICK" ? 42 : DEMO_CS_LENGTH;
  return {
    localPlayerCellId: 2,
    myTeam: team(0, allyIds, roles),
    theirTeam: team(1, enemyIds, DEMO_ROLE_ORDER),
    actions: [actions],
    timer: { phase, adjustedTimeLeftInPhase: (phaseEnd - t) * 1000 },
  };
}
