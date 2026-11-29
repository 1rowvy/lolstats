// Final champion guide: the hand-written guide merged field by field with the auto-guide.
// Hand-written wins; whatever it leaves out comes from Data Dragon, the archetype texts and the build engine.

import type { Champion } from "./ddragon";
import { difficultyLevel } from "./ddragon";
import type { GameData } from "./data";
import { ARCHETYPE_HINTS, archetypeFor, type Archetype } from "./archetype";
import { buildFor, runesFor, skillOrderFor, skillOrderFromLevels, type Build, type RunePage, type SkillOrder } from "./builds";
import { HAND_GUIDES } from "../data/champions";
import type { Combo, GamePlan, Matchup } from "../data/champions/types";
import { ARCHETYPE_TEXTS, ROLE_EARLY } from "../data/archetypes";
import { championRoles, type Role } from "../data/roles";

export type GuideField =
  | "summary"
  | "strengths"
  | "weaknesses"
  | "combos"
  | "gamePlan"
  | "powerSpikes"
  | "matchups"
  | "mistakes"
  | "build"
  | "runes"
  | "skills";

export interface ResolvedGuide {
  champion: Champion;
  role: Role;
  /** usual roles, main first */
  roles: Role[];
  archetype: Archetype;
  /** a hand-written guide exists for this champion */
  hand: boolean;
  /** fields that came from the auto-guide */
  auto: Set<GuideField>;
  /** patch the hand-written guide was written for */
  patch?: string;
  /** how many patches the hand-written guide is behind the current one */
  patchesBehind: number;
  difficulty: 1 | 2 | 3;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  combos: Combo[];
  gamePlan: Required<GamePlan>;
  powerSpikes: string[];
  matchups: Matchup[];
  mistakes: string[];
  build: Build;
  runes: RunePage;
  skills: SkillOrder;
}

/** A guide is considered outdated when it is this many patches behind. */
export const STALE_PATCHES = 3;

/** "16.23.1" → [16, 23]. */
function parsePatch(v: string): [number, number] | null {
  const m = /^(\d+)\.(\d+)/.exec(v);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

/** Patches between two versions. A season has about 24 patches. */
export function patchDistance(from: string, to: string): number {
  const a = parsePatch(from);
  const b = parsePatch(to);
  if (!a || !b) return 0;
  return Math.max(0, (b[0] - a[0]) * 24 + (b[1] - a[1]));
}

export function guideRoles(champ: Champion): Role[] {
  return HAND_GUIDES[champ.id]?.roles ?? championRoles(champ.id, champ.tags);
}

export function resolveGuide(data: GameData, champ: Champion, role: Role, enemies: Champion[] = []): ResolvedGuide {
  const g = HAND_GUIDES[champ.id];
  const archetype = archetypeFor(champ, role);
  const texts = ARCHETYPE_TEXTS[archetype];
  const roleGuide = g?.byRole?.[role];
  const auto = new Set<GuideField>();

  function pick<T>(field: GuideField, hand: T | undefined, fallback: T, empty = (v: T) => Array.isArray(v) && v.length === 0): T {
    if (hand !== undefined && !empty(hand)) return hand;
    auto.add(field);
    return fallback;
  }

  const autoPlan: Required<GamePlan> = {
    early: ROLE_EARLY[role] ?? texts.gamePlan.early ?? "",
    afterSix: texts.gamePlan.afterSix ?? "",
    mid: texts.gamePlan.mid ?? "",
    late: texts.gamePlan.late ?? "",
    teamfight: texts.gamePlan.teamfight ?? "",
  };
  const handPlan = g?.gamePlan;
  const gamePlan: Required<GamePlan> = { ...autoPlan };
  if (handPlan && Object.values(handPlan).some(Boolean)) {
    for (const k of Object.keys(autoPlan) as (keyof GamePlan)[]) if (handPlan[k]) gamePlan[k] = handPlan[k]!;
  } else {
    auto.add("gamePlan");
  }

  const build = buildFor(data, champ, role, enemies, roleGuide);
  if (!roleGuide?.build) auto.add("build");
  const runes = runesFor(data, champ, role, roleGuide?.runes);
  if (!roleGuide?.runes) auto.add("runes");
  const skills = roleGuide?.skillOrder
    ? skillOrderFromLevels(roleGuide.skillOrder.levels, roleGuide.skillOrder.reason)
    : skillOrderFor(champ, archetype);
  if (!roleGuide?.skillOrder) auto.add("skills");

  return {
    champion: champ,
    role,
    roles: guideRoles(champ),
    archetype,
    hand: !!g,
    auto,
    patch: g?.patch,
    patchesBehind: g ? patchDistance(g.patch, data.version) : 0,
    difficulty: g?.difficulty ?? difficultyLevel(champ),
    summary: pick("summary", g?.summary, ARCHETYPE_HINTS[archetype], (v) => !v),
    strengths: pick("strengths", g?.strengths, texts.strengths),
    weaknesses: pick("weaknesses", g?.weaknesses, texts.weaknesses),
    combos: pick("combos", g?.combos, []),
    gamePlan,
    powerSpikes: pick("powerSpikes", g?.powerSpikes, texts.powerSpikes),
    matchups: pick("matchups", g?.matchups?.filter((m) => m.champion in data.champions), []),
    mistakes: pick("mistakes", g?.mistakes, texts.mistakes),
    build,
    runes,
    skills,
  };
}
