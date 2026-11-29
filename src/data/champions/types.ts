// Shape of a hand-written champion guide. Every field except `patch` is optional:
// whatever is missing is filled in from the auto-guide (Data Dragon + archetype + build engine).
// Items, runes and summoner spells are referenced by ID, never by name.

import type { Role } from "../roles";

/** A choice with the reason why it is made. Every build/rune/spell entry needs one. */
export interface Reasoned<T> {
  id: T;
  reason: string;
}

export type SpellKey = "Q" | "W" | "E" | "R";

/**
 * One step of a combo: an ability key, a basic attack (`AA`), or a summoner spell by its numeric
 * Data Dragon key (`S4` = Flash, `S14` = Ignite). A trailing `2` means a recast (`R2`).
 */
export type ComboKey = SpellKey | `${SpellKey}2` | "AA" | `S${number}`;

export interface GuideBuild {
  /** starting items; `count` for potions */
  start?: (Reasoned<string> & { count?: number })[];
  boots?: Reasoned<string>;
  /** first three legendary items, in order */
  core?: Reasoned<string>[];
  /** legendary items 4–5 in the usual order */
  full?: Reasoned<string>[];
  situational?: Reasoned<string>[];
}

export interface GuideRunes {
  primaryTree: number;
  keystone: Reasoned<number>;
  /** one rune per row 1–3 of the primary tree */
  primary: Reasoned<number>[];
  secondaryTree: number;
  /** two runes from different rows of the secondary tree */
  secondary: Reasoned<number>[];
  /** stat shards, three rows */
  shards?: Reasoned<number>[];
}

export interface RoleGuide {
  build?: GuideBuild;
  runes?: GuideRunes;
  summoners?: Reasoned<string>[];
  /** levels 1..18, which key to level up */
  skillOrder?: { levels: SpellKey[]; reason: string };
}

export interface GamePlan {
  /** levels 1–5 */
  early?: string;
  afterSix?: string;
  mid?: string;
  late?: string;
  teamfight?: string;
}

export interface Combo {
  name: string;
  keys: ComboKey[];
  when: string;
  reason: string;
}

export interface Matchup {
  /** Data Dragon champion id */
  champion: string;
  difficulty: "easy" | "hard";
  tip: string;
}

export interface ChampionGuide {
  /** patch the guide was written for, e.g. "16.23" */
  patch: string;
  roles?: Role[];
  difficulty?: 1 | 2 | 3;
  /** what the champion does and why people like them */
  summary?: string;
  strengths?: string[];
  weaknesses?: string[];
  combos?: Combo[];
  gamePlan?: GamePlan;
  powerSpikes?: string[];
  matchups?: Matchup[];
  mistakes?: string[];
  /** per-role build, runes, spells and skill order */
  byRole?: Partial<Record<Role, RoleGuide>>;
}
