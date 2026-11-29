// Registry of hand-written guides. Key = Data Dragon champion id (e.g. "MissFortune").
// Add a file `<ChampionId>.ts` exporting a `ChampionGuide` and register it here.

import type { ChampionGuide } from "./types";

export const HAND_GUIDES: Record<string, ChampionGuide> = {};

export function hasHandGuide(championId: string): boolean {
  return championId in HAND_GUIDES;
}
