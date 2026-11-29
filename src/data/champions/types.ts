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

export interface GuideBuild {
  start?: Reasoned<string>[];
  boots?: Reasoned<string>;
  core?: Reasoned<string>[];
  /** items 4–6 in the usual order */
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

export interface ChampionGuide {
  /** patch the guide was written for, e.g. "16.23" */
  patch: string;
  roles?: Role[];
  difficulty?: 1 | 2 | 3;
  /** what the champion does and why people like them */
  summary?: string;
  strengths?: string[];
  weaknesses?: string[];
  combos?: { keys: string[]; when: string; reason: string }[];
  gamePlan?: { early?: string; afterSix?: string; mid?: string; late?: string; teamfight?: string };
  powerSpikes?: string[];
  matchups?: { champion: string; difficulty: "easy" | "hard"; tip: string }[];
  mistakes?: string[];
  /** per-role build, runes, spells and skill order */
  byRole?: Partial<Record<Role, RoleGuide>>;
}
