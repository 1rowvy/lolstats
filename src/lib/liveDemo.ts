// Demo match simulator for the live coach. Produces snapshots in the same shape as the Live Client API
// (`allgamedata`), so the whole coach can be built and tested on Linux without the game.
// The numbers are rough on purpose: the goal is to exercise every coach rule, not to model LoL exactly.

import type { Champion } from "./ddragon";
import type { GameData } from "./data";
import { buildFor } from "./builds";
import { buyOrder, CONTROL_WARD, remainingCost, type AllGameData, type LiveEvent, type LivePlayer, type TeamId } from "./live";
import { HAND_GUIDES } from "../data/champions";
import { championRoles, ROLES, type Role } from "../data/roles";

/** Default line-ups for the demo, one champion per role. */
const ALLIES: Record<Role, string> = { top: "Garen", jungle: "Amumu", mid: "Annie", bot: "MissFortune", support: "Leona" };
const ENEMIES: Record<Role, string> = { top: "Darius", jungle: "Warwick", mid: "Lux", bot: "Caitlyn", support: "Soraka" };
const SPARE = ["Malphite", "MasterYi", "Malzahar", "Ashe", "Morgana", "Ahri", "Jinx", "Nautilus", "Vi", "Ezreal"];
const POSITION: Record<Role, string> = { top: "TOP", jungle: "JUNGLE", mid: "MIDDLE", bot: "BOTTOM", support: "UTILITY" };
const DRAGON_TYPES = ["Fire", "Water", "Earth", "Air", "Hextech", "Chemtech"];
const TRINKET = "3340";
const STARTERS = new Set(["1054", "1055", "1056", "2003", "1082", "1083"]);

export const DEMO_NAME = "Новичок";
export const DEMO_DURATION = 30 * 60;

interface Sim {
  champ: Champion;
  role: Role;
  team: TeamId;
  name: string;
  me: boolean;
  csRate: number;
  levelRate: number;
  wardRate: number;
  cs: number;
  ward: number;
  gold: number;
  inv: string[];
  order: string[];
  kills: number;
  deaths: number;
  assists: number;
  deadUntil: number;
  nextShop: number;
}

function rnd(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function pickOne<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

export class DemoMatch {
  time = 0;
  private players: Sim[] = [];
  private events: LiveEvent[] = [];
  private eventId = 0;
  private health = 1;
  /** when the demo player goes back to base */
  private recallAt: number | null = null;
  private nextDragon = 5 * 60 + rnd(30, 90);
  private nextBaron = 20 * 60 + rnd(60, 200);
  private nextTurret = 11 * 60;
  private ended = false;

  constructor(
    private data: GameData,
    myChampion: string,
  ) {
    const champs = data.champions;
    const mine = champs[myChampion] ?? champs.Garen ?? data.championList[0];
    const myRole = championRoles(mine.id, mine.tags)[0];
    const used = new Set([mine.id]);
    const take = (id: string) => {
      const c = !used.has(id) && champs[id] ? champs[id] : data.championList.find((x) => !used.has(x.id) && SPARE.includes(x.id)) ?? data.championList.find((x) => !used.has(x.id))!;
      used.add(c.id);
      return c;
    };
    const enemies = ROLES.map((r) => ({ role: r, champ: take(ENEMIES[r]) }));
    const allies = ROLES.map((r) => ({ role: r, champ: r === myRole ? mine : take(ALLIES[r]) }));

    const add = (champ: Champion, role: Role, team: TeamId, i: number) => {
      const me = champ.id === mine.id;
      const foes = (team === "ORDER" ? enemies : allies).map((e) => e.champ);
      const build = buildFor(data, champ, role, foes, HAND_GUIDES[champ.id]?.byRole?.[role]);
      const farm = role === "support" ? 0.5 : role === "jungle" ? 5 : rnd(6.2, 7.6);
      const p: Sim = {
        champ,
        role,
        team,
        name: me ? DEMO_NAME : `Игрок ${team === "ORDER" ? i + 1 : i + 6}`,
        me,
        // The demo player farms a bit too slowly and wards too little, so the coach has something to say.
        csRate: (me ? Math.min(farm, 5.2) : farm) / 60,
        levelRate: role === "support" ? 0.85 : role === "jungle" ? 0.95 : rnd(0.97, 1.05),
        wardRate: (me ? 0.3 : role === "support" ? 1.4 : 0.5) / 60,
        cs: 0,
        ward: 0,
        gold: 500,
        inv: [],
        order: buyOrder(build).map((b) => b.id),
        kills: 0,
        deaths: 0,
        assists: 0,
        deadUntil: 0,
        nextShop: rnd(150, 260),
      };
      for (const s of build.start) {
        const item = data.items[s.id];
        if (!item) continue;
        for (let n = 0; n < (s.count ?? 1) && p.gold >= item.gold.total; n++) {
          p.inv.push(s.id);
          p.gold -= item.gold.total;
        }
      }
      this.players.push(p);
    };
    allies.forEach((a, i) => add(a.champ, a.role, "ORDER", i));
    enemies.forEach((e, i) => add(e.champ, e.role, "CHAOS", i));
    this.push({ EventName: "GameStart" });
  }

  get isOver() {
    return this.ended;
  }

  private push(e: Omit<LiveEvent, "EventID" | "EventTime">) {
    this.events.push({ ...e, EventID: this.eventId++, EventTime: this.time });
  }

  private level(p: Sim) {
    return Math.min(18, Math.floor(1 + 1.1 * Math.pow(this.time / 60, 0.75) * p.levelRate));
  }

  private shop(p: Sim) {
    const items = this.data.items;
    for (;;) {
      const next = p.order.find((id) => !p.inv.includes(id));
      if (!next) break;
      const inv = [...p.inv];
      const cost = remainingCost(items, next, inv);
      if (p.gold >= cost) {
        p.gold -= cost;
        p.inv = [...inv, next];
        continue;
      }
      // Buy the most expensive component we can afford, then stop.
      const part = (items[next].from ?? [])
        .filter((id) => !p.inv.includes(id) && items[id] && remainingCost(items, id, [...p.inv]) <= p.gold)
        .sort((a, b) => items[b].gold.total - items[a].gold.total)[0];
      if (!part) break;
      const inv2 = [...p.inv];
      p.gold -= remainingCost(items, part, inv2);
      p.inv = [...inv2, part];
    }
    if (p.me && this.time > 8 * 60 && !p.inv.includes(CONTROL_WARD) && Math.random() < 0.3 && p.gold >= 75) {
      p.inv.push(CONTROL_WARD);
      p.gold -= 75;
    }
    // Six slots: starting items are sold first.
    while (p.inv.length > 6) {
      const i = p.inv.findIndex((id) => STARTERS.has(id));
      p.inv.splice(i >= 0 ? i : 0, 1);
    }
    if (p.me) this.health = 1;
  }

  private alive(team: TeamId) {
    return this.players.filter((p) => p.team === team && p.deadUntil <= this.time);
  }

  private fight() {
    const allyWins = Math.random() < 0.52;
    const winners = this.alive(allyWins ? "ORDER" : "CHAOS");
    const losers = this.alive(allyWins ? "CHAOS" : "ORDER");
    if (!winners.length || !losers.length) return;
    const killer = pickOne(winners);
    const victim = pickOne(losers);
    const assisters = winners.filter((w) => w !== killer && Math.random() < 0.35);
    const first = !this.events.some((e) => e.EventName === "ChampionKill");
    killer.kills++;
    killer.gold += 300;
    for (const a of assisters) {
      a.assists++;
      a.gold += 120;
    }
    victim.deaths++;
    victim.deadUntil = this.time + 6 + this.level(victim) * 2.2;
    this.push({ EventName: "ChampionKill", KillerName: killer.name, VictimName: victim.name, Assisters: assisters.map((a) => a.name) });
    if (first) this.push({ EventName: "FirstBlood", Recipient: killer.name });
    if (victim.me) {
      this.shop(victim);
      this.recallAt = null;
    }
  }

  /** Advance the match by `sec` game seconds, one second at a time. */
  advance(sec: number) {
    for (let i = 0; i < sec && !this.ended; i++) this.step();
  }

  private step() {
    this.time += 1;
    const t = this.time;
    if (t === 65) this.push({ EventName: "MinionsSpawning" });

    for (const p of this.players) {
      const dead = p.deadUntil > t;
      if (t > 65) p.gold += 2.1 + (p.role === "support" ? 0.9 : 0);
      if (!dead && t > 85) {
        const gained = p.csRate * rnd(0.6, 1.4);
        p.cs += gained;
        p.gold += gained * 20;
        p.ward += p.wardRate * rnd(0.5, 1.5);
      }
      if (!p.me && t >= p.nextShop) {
        this.shop(p);
        p.nextShop = t + rnd(180, 300);
      }
    }

    const me = this.players.find((p) => p.me)!;
    if (me.deadUntil <= t) {
      // Lane trades chip away at health; a recall or death resets it.
      this.health = Math.min(1, Math.max(0.05, this.health - rnd(0, 0.035) + 0.012));
      const next = me.order.find((id) => !me.inv.includes(id));
      // The demo player recalls a little after they can afford the next item, so the tip stays visible.
      const affordable = next && remainingCost(this.data.items, next, [...me.inv]) <= me.gold;
      if ((affordable || this.health < 0.15 || me.gold > 2000) && this.recallAt === null) this.recallAt = t + rnd(35, 60);
      if (this.recallAt !== null && t >= this.recallAt) {
        this.shop(me);
        this.recallAt = null;
      }
    }

    if (t > 90 && Math.random() < 1 / 45) this.fight();

    if (t >= this.nextDragon) {
      const ally = Math.random() < 0.5;
      const killer = pickOne(this.players.filter((p) => p.team === (ally ? "ORDER" : "CHAOS") && p.role === "jungle"));
      this.push({ EventName: "DragonKill", KillerName: killer.name, DragonType: pickOne(DRAGON_TYPES), Stolen: Math.random() < 0.1 ? "True" : "False" });
      this.nextDragon = t + 5 * 60 + rnd(30, 120);
    }
    if (t >= this.nextBaron) {
      const ally = Math.random() < 0.5;
      const killer = pickOne(this.players.filter((p) => p.team === (ally ? "ORDER" : "CHAOS")));
      this.push({ EventName: "BaronKill", KillerName: killer.name, Stolen: "False" });
      this.nextBaron = t + 6 * 60 + rnd(60, 200);
    }
    if (t >= this.nextTurret) {
      const ally = Math.random() < 0.5;
      const killer = pickOne(this.players.filter((p) => p.team === (ally ? "ORDER" : "CHAOS")));
      const lane = pickOne(["L", "C", "R"]);
      if (!this.events.some((e) => e.EventName === "TurretKilled")) this.push({ EventName: "FirstBrick", KillerName: killer.name });
      this.push({ EventName: "TurretKilled", KillerName: killer.name, TurretKilled: `Turret_${ally ? "T2" : "T1"}_${lane}_03_A` });
      this.nextTurret = t + rnd(90, 200);
    }

    if (t >= DEMO_DURATION) {
      const ours = this.players.filter((p) => p.team === "ORDER").reduce((s, p) => s + p.kills, 0);
      const theirs = this.players.filter((p) => p.team === "CHAOS").reduce((s, p) => s + p.kills, 0);
      this.push({ EventName: "GameEnd", Result: ours >= theirs ? "Win" : "Lose" });
      this.ended = true;
    }
  }

  snapshot(): AllGameData {
    const me = this.players.find((p) => p.me)!;
    const players: LivePlayer[] = this.players.map((p) => ({
      championName: p.champ.name,
      rawChampionName: `game_character_displayname_${p.champ.id}`,
      riotId: `${p.name}#DEMO`,
      riotIdGameName: p.name,
      summonerName: p.name,
      team: p.team,
      position: POSITION[p.role],
      level: this.level(p),
      isDead: p.deadUntil > this.time,
      respawnTimer: Math.max(0, p.deadUntil - this.time),
      items: [...p.inv.map((id, slot) => ({ itemID: Number(id), count: 1, slot })), { itemID: Number(TRINKET), count: 1, slot: 6 }],
      scores: { kills: p.kills, deaths: p.deaths, assists: p.assists, creepScore: Math.floor(p.cs), wardScore: Math.floor(p.ward) },
    }));
    return {
      activePlayer: {
        riotId: `${me.name}#DEMO`,
        riotIdGameName: me.name,
        summonerName: me.name,
        currentGold: me.gold,
        level: this.level(me),
        championStats: { currentHealth: me.deadUntil > this.time ? 0 : this.health * 1000, maxHealth: 1000 },
      },
      allPlayers: players,
      events: { Events: [...this.events] },
      gameData: { gameMode: "CLASSIC", gameTime: this.time, mapNumber: 11 },
    };
  }
}
