// Records a match while the live coach watches it, then turns it into a LocalMatch for the history
// and the post-game breakdown. Everything comes from what the player saw: the scoreboard, the kill feed
// and their own gold. Samples are taken every 20 s of game time.

import type { GameData } from "./data";
import { itemTier } from "./ddragon";
import { buildModel, type AllGameData, type LiveModel } from "./live";
import type { LocalMatch, MatchMark, MatchSample } from "./storage";
import type { Role } from "../data/roles";

const SAMPLE_EVERY = 20;
/** Matches shorter than this that vanish without a result (remakes, practice) are not saved. */
export const MIN_SAVE_TIME = 5 * 60;

function teamGold(list: LiveModel["allies"]): number {
  return list.reduce((s, p) => s + p.itemGold, 0);
}

export class MatchRecorder {
  private samples: MatchSample[] = [];
  private buys: { t: number; id: string }[] = [];
  private seen = new Set<string>();
  private lastT = -Infinity;

  constructor(private data: GameData) {}

  push(g: AllGameData, role: Role | null) {
    const m = buildModel(this.data, g, role);
    if (!m) return;
    // Completed items: the first time a legendary item or upgraded boots shows up in the inventory.
    for (const id of m.me.itemIds) {
      if (this.seen.has(id)) continue;
      this.seen.add(id);
      const item = this.data.items[id];
      if (!item) continue;
      const tier = itemTier(item);
      if (tier === "legendary" || (tier === "boots" && item.gold.total > 300)) this.buys.push({ t: Math.round(m.time), id });
    }
    if (m.time - this.lastT < SAMPLE_EVERY) return;
    this.lastT = m.time;
    this.samples.push({
      t: Math.round(m.time),
      cs: m.me.raw.scores.creepScore,
      nw: m.me.itemGold + m.gold,
      lvl: m.me.raw.level,
      diff: teamGold(m.allies) - teamGold(m.enemies),
      oppCs: m.opponent?.raw.scores.creepScore ?? null,
    });
  }

  /** The finished match, or null when it is too short to be worth saving. */
  finish(g: AllGameData, role: Role | null, demo: boolean, startedAt: number): LocalMatch | null {
    const m = buildModel(this.data, g, role);
    if (!m || (!m.ended && m.time < MIN_SAVE_TIME)) return null;
    this.lastT = -Infinity;
    this.push(g, role);
    const s = m.me.raw.scores;
    const teamKills = m.allies.reduce((sum, p) => sum + p.raw.scores.kills, 0);

    const marks: MatchMark[] = [];
    const champOf = (name?: string) => (name ? m.byName.get(name) : undefined);
    for (const e of m.events) {
      const t = Math.round(e.EventTime);
      const killer = champOf(e.KillerName);
      switch (e.EventName) {
        case "ChampionKill": {
          const victim = champOf(e.VictimName);
          if (killer?.me) marks.push({ t, k: "kill", by: victim?.champ?.id });
          else if (victim?.me) marks.push({ t, k: "death", by: killer?.champ?.id ?? (e.KillerName?.startsWith("Turret") ? "turret" : undefined) });
          else if ((e.Assisters ?? []).some((a) => champOf(a)?.me)) marks.push({ t, k: "assist", by: victim?.champ?.id });
          break;
        }
        case "DragonKill":
        case "BaronKill":
        case "HeraldKill":
        case "HordeKill": {
          const k = ({ DragonKill: "dragon", BaronKill: "baron", HeraldKill: "herald", HordeKill: "grubs" } as const)[e.EventName];
          marks.push({ t, k, ally: killer ? killer.ally : undefined });
          break;
        }
        case "TurretKilled":
        case "InhibKilled": {
          const name = e.TurretKilled ?? e.InhibKilled ?? "";
          const owner = /_T1_/.test(name) ? "ORDER" : /_T2_/.test(name) ? "CHAOS" : null;
          if (owner) marks.push({ t, k: e.EventName === "TurretKilled" ? "turret" : "inhib", ally: owner !== m.team });
          break;
        }
      }
    }

    return {
      id: `${demo ? "demo" : "game"}-${m.me.name}-${startedAt}`,
      date: new Date().toISOString(),
      demo,
      champion: m.me.champ?.id ?? m.me.champName,
      role: m.me.role,
      result: m.ended,
      kills: s.kills,
      deaths: s.deaths,
      assists: s.assists,
      cs: s.creepScore,
      wardScore: s.wardScore,
      duration: Math.round(m.time),
      items: m.me.itemIds,
      opponent: m.opponent?.champ?.id ?? null,
      allies: m.allies.filter((p) => !p.me).map((p) => p.champ?.id ?? p.champName),
      enemies: m.enemies.map((p) => p.champ?.id ?? p.champName),
      teamKills,
      netWorth: m.me.itemGold + m.gold,
      timeline: this.samples,
      buys: this.buys,
      marks,
    };
  }
}
