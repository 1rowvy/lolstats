// Registry of hand-written guides. Key = Data Dragon champion id (e.g. "MissFortune").
// Add a file `<ChampionId>.ts` exporting a `ChampionGuide` and register it here.

import type { ChampionGuide } from "./types";
// top
import { Garen } from "./Garen";
import { Malphite } from "./Malphite";
import { Darius } from "./Darius";
// jungle
import { Warwick } from "./Warwick";
import { Amumu } from "./Amumu";
import { MasterYi } from "./MasterYi";
// mid
import { Annie } from "./Annie";
import { Lux } from "./Lux";
import { Malzahar } from "./Malzahar";

export const HAND_GUIDES: Record<string, ChampionGuide> = {
  Garen,
  Malphite,
  Darius,
  Warwick,
  Amumu,
  MasterYi,
  Annie,
  Lux,
  Malzahar,
};

export function hasHandGuide(championId: string): boolean {
  return championId in HAND_GUIDES;
}
