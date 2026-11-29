// Post-game breakdown: a grade for the game, a one-line story, and what went differently from the
// player's usual games. Our own rules on the player's own numbers; it is a learning aid, not a rank.

import type { GameData } from "./data";
import type { LocalMatch } from "./storage";
import { CS_TARGET, csPerMin } from "./live";
import { DemoMatch } from "./liveDemo";
import { MatchRecorder } from "./matchRecord";
import { ROLE_SHORT, type Role } from "../data/roles";

export interface GradePart {
  label: string;
  /** 0..1 */
  value: number;
  weight: number;
  detail: string;
}

export interface Grade {
  score: number;
  letter: "S" | "A" | "B" | "C" | "D";
  parts: GradePart[];
}

const VISION_TARGET: Record<Role, number> = { top: 0.6, mid: 0.6, bot: 0.6, jungle: 0.9, support: 1.6 };

const clamp = (v: number) => Math.max(0, Math.min(1, v));

export function killParticipation(m: LocalMatch): number | null {
  return m.teamKills ? (m.kills + m.assists) / m.teamKills : null;
}

export function gradeMatch(m: LocalMatch): Grade {
  const min = Math.max(1, m.duration / 60);
  const role = (m.role ?? "mid") as Role;
  const parts: GradePart[] = [];
  const target = CS_TARGET[role];
  const csm = csPerMin(m.cs, m.duration);
  if (target) parts.push({ label: "Фарм", value: clamp(csm / target), weight: 30, detail: `${csm.toFixed(1)} в минуту при цели ${target}` });
  const dpm10 = m.deaths / (min / 10);
  parts.push({ label: "Выживание", value: clamp(1 - (dpm10 - 1) / 4), weight: 25, detail: `${m.deaths} смертей, ${dpm10.toFixed(1)} за 10 минут` });
  const kp = killParticipation(m);
  if (kp !== null) parts.push({ label: "Участие в убийствах", value: clamp(kp / 0.6), weight: 20, detail: `${Math.round(kp * 100)}% убийств команды` });
  const vpm = m.wardScore / min;
  parts.push({ label: "Обзор", value: clamp(vpm / VISION_TARGET[role]), weight: role === "support" ? 30 : 15, detail: `${m.wardScore} очков, ${vpm.toFixed(2)} в минуту` });
  if (m.netWorth) parts.push({ label: "Золото", value: clamp(m.netWorth / min / 420), weight: 10, detail: `${Math.round(m.netWorth / min)} золота в минуту` });

  const total = parts.reduce((s, p) => s + p.weight, 0);
  const score = Math.round((parts.reduce((s, p) => s + p.value * p.weight, 0) / total) * 100);
  const letter = score >= 85 ? "S" : score >= 70 ? "A" : score >= 55 ? "B" : score >= 40 ? "C" : "D";
  return { score, letter, parts };
}

/** Lane result at ~10 minutes against the lane opponent: CS difference plus solo kills between them. */
export function laneResult(m: LocalMatch): "won" | "lost" | "even" | null {
  if (!m.timeline?.length || !m.opponent || m.role === "jungle" || m.role === "support") return null;
  const s = m.timeline.reduce((best, x) => (Math.abs(x.t - 600) < Math.abs(best.t - 600) ? x : best));
  if (s.oppCs === null || s.t < 360) return null;
  const kills = (m.marks ?? []).filter((x) => x.t <= s.t && x.k === "kill" && x.by === m.opponent).length;
  const deaths = (m.marks ?? []).filter((x) => x.t <= s.t && x.k === "death" && x.by === m.opponent).length;
  const score = s.cs - s.oppCs + 15 * (kills - deaths);
  return score >= 12 ? "won" : score <= -12 ? "lost" : "even";
}

/** Minute after which the gold lead stayed on one side until the end ("the game slipped away"). */
export function decisiveMinute(m: LocalMatch): number | null {
  const tl = m.timeline ?? [];
  if (tl.length < 6 || !m.result) return null;
  const sign = m.result === "win" ? 1 : -1;
  for (let i = tl.length - 1; i >= 0; i--) {
    if (tl[i].diff * sign <= 0) return i === tl.length - 1 ? null : Math.round(tl[i + 1].t / 60);
  }
  return Math.round(tl[0].t / 60);
}

export function storyLine(m: LocalMatch, data: GameData): string {
  const parts: string[] = [];
  const role = m.role ? ROLE_SHORT[m.role as Role] : "";
  const opp = m.opponent ? data.champions[m.opponent]?.name : null;
  parts.push(`${role}${opp ? ` против ${opp}` : ""}.`);
  const lane = laneResult(m);
  if (lane === "won") parts.push("Выиграл линию.");
  if (lane === "lost") parts.push("Проиграл линию.");
  if (lane === "even") parts.push("Линия прошла на равных.");
  const minute = decisiveMinute(m);
  if (minute !== null && minute > 3) parts.push(m.result === "win" ? `С ${minute}-й минуты команда не отдавала преимущество.` : `К ${minute}-й минуте игра ушла.`);
  return parts.join(" ");
}

export interface Factor {
  good: boolean;
  title: string;
  detail: string;
}

interface Avg {
  deaths: number;
  csm: number;
  kp: number | null;
  vpm: number;
  n: number;
}

function average(list: LocalMatch[]): Avg | null {
  if (!list.length) return null;
  const kps = list.map(killParticipation).filter((x): x is number => x !== null);
  return {
    deaths: list.reduce((s, m) => s + m.deaths, 0) / list.length,
    csm: list.reduce((s, m) => s + csPerMin(m.cs, m.duration), 0) / list.length,
    kp: kps.length ? kps.reduce((a, b) => a + b, 0) / kps.length : null,
    vpm: list.reduce((s, m) => s + m.wardScore / Math.max(1, m.duration / 60), 0) / list.length,
    n: list.length,
  };
}

/**
 * What decided the game, compared with the player's games of the opposite result
 * (a loss is compared with wins and vice versa), or with beginner targets when there are too few.
 */
export function factors(m: LocalMatch, history: LocalMatch[]): { list: Factor[]; basis: string } {
  const lost = m.result === "lose";
  const pool = history.filter((h) => h.id !== m.id && h.demo === m.demo && h.result === (lost ? "win" : "lose"));
  const avg = pool.length >= 3 ? average(pool) : null;
  const role = (m.role ?? "mid") as Role;
  const csm = csPerMin(m.cs, m.duration);
  const kp = killParticipation(m);
  const vpm = m.wardScore / Math.max(1, m.duration / 60);
  const ref = avg ?? { deaths: 5, csm: CS_TARGET[role] ?? 0, kp: 0.5, vpm: VISION_TARGET[role], n: 0 };
  const where = avg ? (lost ? "в победах" : "в поражениях") : "цель";
  const list: Factor[] = [];

  const dDeaths = m.deaths - ref.deaths;
  if (Math.abs(dDeaths) >= 2) {
    list.push({
      good: dDeaths < 0,
      title: `Смертей за игру: ${m.deaths} — ${where} ${ref.deaths.toFixed(0)}`,
      detail:
        dDeaths > 0
          ? "Каждая смерть — около 300 золота врагу и время без фарма. Посмотри на вкладке «Смерти», когда и от кого ты погибал."
          : "Ты погибал реже обычного: команда дольше играла впятером.",
    });
  }
  if (CS_TARGET[role]) {
    const d = csm - ref.csm;
    if (Math.abs(d) >= 0.8) {
      list.push({
        good: d > 0,
        title: `Фарм: ${csm.toFixed(1)} в минуту — ${where} ${ref.csm.toFixed(1)}`,
        detail: d < 0 ? "Меньше фарма — позже предметы. Посмотри на вкладке «Фарм», в какой момент ты отстал." : "Хороший фарм дал предметы раньше обычного.",
      });
    }
  }
  if (kp !== null && ref.kp !== null) {
    const d = kp - ref.kp;
    if (Math.abs(d) >= 0.12) {
      list.push({
        good: d > 0,
        title: `Участие в убийствах: ${Math.round(kp * 100)}% — ${where} ${Math.round(ref.kp * 100)}%`,
        detail: d < 0 ? "Команда дралась без тебя. Следи за мини-картой: драки у объектов видно заранее." : "Ты был рядом, когда команда дралась.",
      });
    }
  }
  const dv = vpm - ref.vpm;
  if (Math.abs(dv) >= 0.25) {
    list.push({
      good: dv > 0,
      title: `Обзор: ${vpm.toFixed(2)} в минуту — ${where} ${ref.vpm.toFixed(2)}`,
      detail: dv < 0 ? "Без тотемов враги нападают неожиданно. Ставь тотем, когда он заряжен." : "Обзор помог видеть врагов заранее.",
    });
  }
  const objs = (m.marks ?? []).filter((x) => x.k === "dragon" || x.k === "baron");
  const ours = objs.filter((x) => x.ally).length;
  if (objs.length >= 2) {
    list.push({
      good: ours * 2 >= objs.length,
      title: `Драконы и Барон: ${ours} из ${objs.length}`,
      detail: "Каждый дракон даёт команде постоянный бонус, а Барон помогает ломать башни.",
    });
  }
  // Problems first for a loss, strengths first for a win.
  list.sort((a, b) => Number(a.good === lost) - Number(b.good === lost));
  const basis = avg ? `сравнение с твоими ${lost ? "победами" : "поражениями"} · ${avg.n} игр` : "сравнение с целями для новичка";
  return { list, basis };
}

/** A whole demo match simulated instantly, for the "example breakdown" button. */
export function instantDemoMatch(data: GameData, champion: string): LocalMatch | null {
  const d = new DemoMatch(data, champion);
  const rec = new MatchRecorder(data);
  while (!d.isOver) {
    d.advance(10);
    rec.push(d.snapshot(), null);
  }
  return rec.finish(d.snapshot(), null, true, Math.round(Date.now() / 1000));
}
