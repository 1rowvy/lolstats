// Live coach: the Live Client API snapshot turned into a model, the next purchase and coaching tips.
// Everything here is computed from one snapshot, so the demo simulator and the real game share the code.
// We only show what the player can see in the game themselves (scoreboard, kill feed, own gold).
// Riot policy: tips highlight important information and explain it; they never dictate what to do,
// and there are no power-spike alerts (levels) or enemy cooldown timers.

import type { Champion, Item } from "./ddragon";
import type { GameData } from "./data";
import type { Build, Pick } from "./builds";
import { fillRoles, type Role } from "../data/roles";

// ---------------------------------------------------------------------------------------------
// Raw Live Client API shapes (only the fields we use)
// ---------------------------------------------------------------------------------------------

export type TeamId = "ORDER" | "CHAOS";

export interface LiveItem {
  itemID: number;
  count: number;
  slot: number;
}

export interface LiveScores {
  kills: number;
  deaths: number;
  assists: number;
  creepScore: number;
  wardScore: number;
}

export interface LivePlayer {
  /** localized display name */
  championName: string;
  /** `game_character_displayname_<Id>` */
  rawChampionName?: string;
  riotId?: string;
  riotIdGameName?: string;
  summonerName?: string;
  team: TeamId;
  /** TOP, JUNGLE, MIDDLE, BOTTOM, UTILITY or "" outside of ranked/draft */
  position?: string;
  level: number;
  isDead: boolean;
  respawnTimer: number;
  isBot?: boolean;
  items: LiveItem[];
  scores: LiveScores;
}

export interface LiveEvent {
  EventID: number;
  EventName: string;
  EventTime: number;
  KillerName?: string;
  VictimName?: string;
  Assisters?: string[];
  Recipient?: string;
  DragonType?: string;
  Stolen?: string;
  TurretKilled?: string;
  InhibKilled?: string;
  KillStreak?: number;
  AcingTeam?: TeamId;
  Result?: string;
}

export interface AllGameData {
  activePlayer?: {
    riotId?: string;
    riotIdGameName?: string;
    summonerName?: string;
    currentGold: number;
    level: number;
    championStats?: { currentHealth: number; maxHealth: number };
  };
  allPlayers: LivePlayer[];
  events: { Events: LiveEvent[] };
  gameData: { gameMode: string; gameTime: number; mapNumber: number };
}

// ---------------------------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------------------------

export interface PlayerView {
  raw: LivePlayer;
  /** name used in events */
  name: string;
  champ: Champion | null;
  /** display name of the champion (Data Dragon, Russian) */
  champName: string;
  role: Role | null;
  ally: boolean;
  me: boolean;
  itemIds: string[];
  /** total cost of the items in the inventory: visible in the scoreboard */
  itemGold: number;
}

export interface LiveModel {
  time: number;
  mode: string;
  map: number;
  team: TeamId;
  me: PlayerView;
  gold: number;
  health: number | null;
  allies: PlayerView[];
  enemies: PlayerView[];
  opponent: PlayerView | null;
  events: LiveEvent[];
  ended: "win" | "lose" | null;
  /** player names → views, for events */
  byName: Map<string, PlayerView>;
}

const POSITIONS: Record<string, Role> = { TOP: "top", JUNGLE: "jungle", MIDDLE: "mid", BOTTOM: "bot", UTILITY: "support" };

export function findChampion(data: GameData, p: LivePlayer): Champion | null {
  const raw = p.rawChampionName?.replace(/^game_character_displayname_/, "").toLowerCase();
  const list = data.championList;
  return (
    (raw && list.find((c) => c.id.toLowerCase() === raw)) ||
    list.find((c) => c.name === p.championName || c.id === p.championName) ||
    null
  );
}

function names(p: { riotId?: string; riotIdGameName?: string; summonerName?: string }): string[] {
  return [p.riotIdGameName, p.riotId, p.summonerName].filter((n): n is string => !!n);
}

/** Builds the model. `myRole` overrides the role when the game does not report positions. */
export function buildModel(data: GameData, g: AllGameData, myRole?: Role | null): LiveModel | null {
  const ap = g.activePlayer;
  if (!ap || !g.allPlayers.length) return null;
  const myNames = new Set(names(ap));
  const meRaw = g.allPlayers.find((p) => names(p).some((n) => myNames.has(n)));
  if (!meRaw) return null;

  const byName = new Map<string, PlayerView>();
  const views = g.allPlayers.map((p): PlayerView => {
    const champ = findChampion(data, p);
    const itemIds = p.items.map((i) => String(i.itemID));
    const v: PlayerView = {
      raw: p,
      name: names(p)[0] ?? p.championName,
      champ,
      champName: champ?.name ?? p.championName,
      role: POSITIONS[p.position ?? ""] ?? null,
      ally: p.team === meRaw.team,
      me: p === meRaw,
      itemIds,
      itemGold: p.items.reduce((s, i) => s + (data.items[String(i.itemID)]?.gold.total ?? 0) * Math.max(1, i.count), 0),
    };
    for (const n of names(p)) byName.set(n, v);
    return v;
  });

  // Fill unknown roles: the first usual role of the champion that is still free in its team.
  for (const team of [true, false]) {
    const list = views.filter((v) => v.ally === team);
    fillRoles(
      list.map((v) => v.champ),
      list.map((v) => v.role),
    ).forEach((r, i) => (list[i].role = r));
  }

  const me = views.find((v) => v.me)!;
  if (myRole) me.role = myRole;
  const enemies = views.filter((v) => !v.ally);
  const opponent = (me.role && enemies.find((e) => e.role === me.role)) || null;

  const events = g.events?.Events ?? [];
  const end = events.find((e) => e.EventName === "GameEnd");
  return {
    time: g.gameData.gameTime,
    mode: g.gameData.gameMode,
    map: g.gameData.mapNumber,
    team: meRaw.team,
    me,
    gold: Math.floor(ap.currentGold),
    health: ap.championStats ? ap.championStats.currentHealth / Math.max(1, ap.championStats.maxHealth) : null,
    allies: views.filter((v) => v.ally),
    enemies,
    opponent,
    events,
    ended: end ? (end.Result === "Win" ? "win" : "lose") : null,
    byName,
  };
}

// ---------------------------------------------------------------------------------------------
// Next purchase
// ---------------------------------------------------------------------------------------------

/** Legendary items and boots in the order a beginner buys them: first item, boots, then the rest. */
export function buyOrder(build: Build): Pick[] {
  const order = [...build.core.slice(0, 1)];
  if (build.boots) order.push(build.boots);
  order.push(...build.core.slice(1), ...build.late);
  return order;
}

/**
 * Gold still needed for `id` given the inventory: owned components count towards the price, as in the shop.
 * Consumes the used components from `inv`.
 */
export function remainingCost(items: Record<string, Item>, id: string, inv: string[]): number {
  const item = items[id];
  if (!item) return 0;
  let cost = item.gold.total;
  for (const part of item.from ?? []) {
    const i = inv.indexOf(part);
    if (i >= 0) {
      inv.splice(i, 1);
      cost -= items[part]?.gold.total ?? 0;
    } else {
      cost -= (items[part]?.gold.total ?? 0) - remainingCost(items, part, inv);
    }
  }
  return Math.max(0, cost);
}

export interface NextBuy {
  pick: Pick;
  item: Item;
  /** gold still needed for the whole item */
  missing: number;
  affordable: boolean;
  /** a component to buy now when the whole item is too expensive */
  part: Item | null;
  /** items of the build already in the inventory */
  done: number;
  total: number;
}

export function nextBuy(data: GameData, build: Build, inventory: string[], gold: number): NextBuy | null {
  const order = buyOrder(build).filter((p) => data.items[p.id]);
  const done = order.filter((p) => inventory.includes(p.id)).length;
  const pick = order.find((p) => !inventory.includes(p.id));
  if (!pick) return null;
  const item = data.items[pick.id];
  const missing = remainingCost(data.items, pick.id, [...inventory]);
  let part: Item | null = null;
  if (gold < missing) {
    // The most expensive missing component we can afford right now.
    const parts = (item.from ?? [])
      .filter((id) => !inventory.includes(id))
      .map((id) => data.items[id])
      .filter((i): i is Item => !!i && remainingCost(data.items, i.id, [...inventory]) <= gold)
      .sort((a, b) => b.gold.total - a.gold.total);
    part = parts[0] ?? null;
  }
  return { pick, item, missing, affordable: gold >= missing, part, done, total: order.length };
}

// ---------------------------------------------------------------------------------------------
// Coaching tips
// ---------------------------------------------------------------------------------------------

export type TipLevel = "good" | "info" | "warn";

export interface Tip {
  id: string;
  level: TipLevel;
  title: string;
  /** why it matters, in plain words */
  why: string;
}

/** CS per minute a beginner should aim for in each role (supports do not farm). */
export const CS_TARGET: Record<Role, number | null> = { top: 7, mid: 7, bot: 7, jungle: 5.5, support: null };

export const CONTROL_WARD = "2055";

export function csPerMin(cs: number, time: number): number {
  return time > 60 ? cs / (time / 60) : 0;
}

export interface Objective {
  name: string;
  /** game time of the next spawn, or null when it is up (alive) */
  at: number | null;
  note: string;
}

const DRAGON_FIRST = 5 * 60;
const DRAGON_RESPAWN = 5 * 60;
const BARON_FIRST = 20 * 60;
const BARON_RESPAWN = 6 * 60;

/** Approximate objective timers from kills seen in the kill feed. */
export function objectives(m: LiveModel): Objective[] {
  const last = (name: string) => m.events.filter((e) => e.EventName === name).pop()?.EventTime;
  const dragon = last("DragonKill");
  const baron = last("BaronKill");
  const dragonAt = dragon !== undefined ? dragon + DRAGON_RESPAWN : DRAGON_FIRST;
  const baronAt = baron !== undefined ? baron + BARON_RESPAWN : BARON_FIRST;
  return [
    {
      name: "Дракон",
      at: m.time < dragonAt ? dragonAt : null,
      note: "Каждый дракон даёт всей команде постоянный бонус. Четыре дракона дают «душу», очень сильный бонус.",
    },
    {
      name: "Барон Нашор",
      at: m.time < baronAt ? baronAt : null,
      note: "Барон усиливает миньонов всей команды: с ним проще ломать башни. Его бьют впятером.",
    },
  ];
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function coachTips(m: LiveModel, buy: NextBuy | null): Tip[] {
  const tips: Tip[] = [];
  const p = m.me.raw;
  const s = p.scores;
  const min = m.time / 60;
  const role = m.me.role;

  if (m.ended) return tips;

  if (p.isDead) {
    tips.push({
      id: "dead",
      level: "info",
      title: `Ты погиб: возрождение через ${Math.ceil(p.respawnTimer)} с`,
      why: buy?.affordable
        ? `Пока ждёшь, открой магазин (P): золота хватает на «${buy.item.name}». Покупать можно и мёртвым.`
        : "Пока ждёшь, открой магазин (P) и купи, что получится: покупать можно и мёртвым. Посмотри на карту, где сейчас враги.",
    });
  }

  if (!p.isDead && m.health !== null && m.health < 0.3 && m.time > 90) {
    tips.push({
      id: "low-hp",
      level: "warn",
      title: "Мало здоровья",
      why: "С таким здоровьем любой обмен ударами опасен. Смерть даёт врагу около 300 золота, а ты теряешь фарм, пока ждёшь возрождения.",
    });
  }

  if (buy?.affordable && !p.isDead) {
    tips.push({
      id: "buy",
      level: "good",
      title: `Хватает золота на «${buy.item.name}»`,
      why: "Золото в кармане не даёт силы, а готовый предмет даёт. Возвращаться на базу (B) удобнее всего, когда волна миньонов ушла к врагу: так меньше потерянного фарма.",
    });
  } else if (m.gold >= 1500 && !p.isDead) {
    tips.push({
      id: "gold",
      level: "info",
      title: `У тебя ${m.gold} золота`,
      why: "Это уже серьёзная прибавка в силе, если превратить его в предметы. Части предмета дают статы сразу, их цена потом вычитается из целого.",
    });
  }

  const target = role ? CS_TARGET[role] : null;
  if (target && m.time > 4 * 60) {
    const csm = csPerMin(s.creepScore, m.time);
    if (csm < target - 1.5) {
      tips.push({
        id: "cs",
        level: "warn",
        title: `Фарм отстаёт: ${csm.toFixed(1)} в минуту (цель ${target})`,
        why:
          role === "jungle"
            ? "Лесные лагеря дают основную часть твоего золота и опыта. Между засадами чисти лагеря по пути, а не стой без дела."
            : "Каждый миньон — это около 20 золота. Добивай миньонов последним ударом (ласт-хит) и не уходи с линии без причины: пропущенная волна — это целый предмет за несколько минут.",
      });
    } else if (csm >= target) {
      tips.push({ id: "cs-ok", level: "good", title: `Отличный фарм: ${csm.toFixed(1)} в минуту`, why: "Так держать: стабильный фарм даёт предметы быстрее, чем у врагов." });
    }
  }

  const opp = m.opponent;
  if (opp && role !== "support" && role !== "jungle" && m.time > 5 * 60) {
    const diff = opp.raw.scores.creepScore - s.creepScore;
    if (diff >= 20) {
      tips.push({
        id: "cs-opp",
        level: "warn",
        title: `${opp.champName} опережает тебя на ${diff} миньонов`,
        why: "Это примерно " + Math.round((diff * 20) / 100) * 100 + " золота разницы: у него больше предметов, поэтому в драке один на один у него преимущество.",
      });
    }
  }
  if (m.time > 6 * 60) {
    const perMin = role === "support" ? 1.2 : role === "jungle" ? 0.7 : 0.4;
    if (s.wardScore < min * perMin) {
      tips.push({
        id: "wards",
        level: "warn",
        title: "Мало обзора",
        why: "Ставь тотем (клавиша 4) в кусты у реки, когда он заряжен. Обзор показывает лесника врага до того, как он нападёт на тебя.",
      });
    }
    if (m.time > 8 * 60 && !m.me.itemIds.includes(CONTROL_WARD) && m.gold >= 75) {
      tips.push({
        id: "control-ward",
        level: "info",
        title: "Нет Тотема контроля",
        why: "Он стоит всего 75 золота, долго светит область и показывает вражеские тотемы и невидимок рядом. Обычно его носят всегда.",
      });
    }
  }

  if (s.deaths >= 4 && s.deaths > s.kills + s.assists / 2) {
    tips.push({
      id: "deaths",
      level: "warn",
      title: `Уже ${s.deaths} смертей`,
      why: "Каждая смерть дарит врагу золото и время. Чаще всего новички погибают, когда заходят далеко вперёд без обзора или не замечают, что враги пропали с карты.",
    });
  }

  const order: Record<TipLevel, number> = { warn: 0, info: 1, good: 2 };
  return tips.sort((a, b) => order[a.level] - order[b.level]);
}

// ---------------------------------------------------------------------------------------------
// Event feed in Russian
// ---------------------------------------------------------------------------------------------

const DRAGONS: Record<string, string> = {
  Fire: "Огненный",
  Water: "Водный",
  Earth: "Горный",
  Air: "Воздушный",
  Hextech: "Хекстековый",
  Chemtech: "Химтековый",
  Elder: "Древний",
};

const MULTI: Record<number, string> = { 2: "двойное", 3: "тройное", 4: "четверное", 5: "ПЕНТАКИЛЛ" };

export interface FeedLine {
  id: number;
  time: number;
  text: string;
  /** good for my team, bad, or neutral */
  tone: "ally" | "enemy" | "neutral";
}

function who(m: LiveModel, name?: string): { label: string; ally: boolean | null } {
  if (!name) return { label: "кто-то", ally: null };
  const v = m.byName.get(name);
  if (v) return { label: v.me ? `${v.champName} (ты)` : v.champName, ally: v.ally };
  if (name.startsWith("Turret")) return { label: "башня", ally: null };
  if (name.startsWith("Minion")) return { label: "миньоны", ally: null };
  if (name.startsWith("SRU") || name.startsWith("Sru")) return { label: "монстр", ally: null };
  return { label: name, ally: null };
}

/** T1 objects belong to ORDER (blue side), T2 to CHAOS. */
function structureOwner(name?: string): TeamId | null {
  if (!name) return null;
  if (/_T1_/.test(name)) return "ORDER";
  if (/_T2_/.test(name)) return "CHAOS";
  return null;
}

function teamTone(ally: boolean | null): FeedLine["tone"] {
  return ally === null ? "neutral" : ally ? "ally" : "enemy";
}

export function feedLine(m: LiveModel, e: LiveEvent): FeedLine | null {
  const base = { id: e.EventID, time: e.EventTime };
  const killer = who(m, e.KillerName);
  const killerTeamWord = killer.ally === null ? "" : killer.ally ? "Наша команда" : "Враги";
  switch (e.EventName) {
    case "GameStart":
      return { ...base, text: "Матч начался. Купи стартовые предметы и иди на свою линию.", tone: "neutral" };
    case "MinionsSpawning":
      return { ...base, text: "Появились миньоны.", tone: "neutral" };
    case "FirstBlood": {
      const r = who(m, e.Recipient);
      return { ...base, text: `Первая кровь: ${r.label}.`, tone: teamTone(r.ally) };
    }
    case "ChampionKill": {
      const victim = who(m, e.VictimName);
      const victimMe = m.byName.get(e.VictimName ?? "")?.me;
      const assists = (e.Assisters ?? []).map((a) => who(m, a).label);
      return {
        ...base,
        text: `${killer.label} убивает ${victim.label}${assists.length ? ` (помогли: ${assists.join(", ")})` : ""}.${victimMe ? " Подумай, почему так вышло: где был враг и видел ли ты его?" : ""}`,
        tone: victim.ally === null ? teamTone(killer.ally) : victim.ally ? "enemy" : "ally",
      };
    }
    case "Multikill":
      return { ...base, text: `${killer.label}: ${MULTI[e.KillStreak ?? 2] ?? "серия"} убийство!`, tone: teamTone(killer.ally) };
    case "Ace":
      return {
        ...base,
        text: e.AcingTeam === m.team ? "Все враги мертвы (ace)." : "Вся наша команда погибла (ace).",
        tone: e.AcingTeam === m.team ? "ally" : "enemy",
      };
    case "FirstBrick":
      return { ...base, text: `Первая башня разрушена (${killer.label}).`, tone: teamTone(killer.ally) };
    case "TurretKilled": {
      const owner = structureOwner(e.TurretKilled);
      if (!owner) return null;
      const ours = owner === m.team;
      return { ...base, text: ours ? "Враги разрушили нашу башню." : "Наша команда разрушила вражескую башню.", tone: ours ? "enemy" : "ally" };
    }
    case "InhibKilled": {
      const owner = structureOwner(e.InhibKilled);
      if (!owner) return null;
      const ours = owner === m.team;
      return {
        ...base,
        text: ours ? "Враги разрушили наш ингибитор: на этой линии пойдут их суперминьоны." : "Разрушен вражеский ингибитор: на этой линии теперь идут наши суперминьоны.",
        tone: ours ? "enemy" : "ally",
      };
    }
    case "DragonKill": {
      const type = DRAGONS[e.DragonType ?? ""] ?? "";
      const stolen = e.Stolen === "True" ? " (украден!)" : "";
      return { ...base, text: `${killerTeamWord || killer.label}: ${type ? `${type.toLowerCase()} ` : ""}дракон${stolen}.`, tone: teamTone(killer.ally) };
    }
    case "HeraldKill":
      return { ...base, text: `${killerTeamWord || killer.label}: Герольд Разлома.`, tone: teamTone(killer.ally) };
    case "HordeKill":
      return { ...base, text: `${killerTeamWord || killer.label}: личинка Бездны.`, tone: teamTone(killer.ally) };
    case "BaronKill":
      return { ...base, text: `${killerTeamWord || killer.label}: Барон Нашор${e.Stolen === "True" ? " (украден!)" : ""}.`, tone: teamTone(killer.ally) };
    case "GameEnd":
      return { ...base, text: e.Result === "Win" ? "Победа!" : "Поражение. Посмотри итоги: что можно было сделать лучше?", tone: e.Result === "Win" ? "ally" : "enemy" };
    default:
      return null;
  }
}
