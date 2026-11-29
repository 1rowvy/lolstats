// Champion archetype: decides the default build, runes, skill order and auto-guide texts.
// Derived from Data Dragon tags and `info`, with manual exceptions where the tags mislead.

import type { Champion } from "./ddragon";
import { championRoles, type Role } from "../data/roles";

export type Archetype =
  | "marksman"
  | "mage"
  | "assassin_ap"
  | "assassin_ad"
  | "fighter_ad"
  | "fighter_ap"
  | "tank"
  | "support_tank"
  | "enchanter";

export type DamageType = "ad" | "ap" | "mixed";

export const ARCHETYPE_NAMES: Record<Archetype, string> = {
  marksman: "Стрелок",
  mage: "Маг",
  assassin_ap: "Убийца (магический урон)",
  assassin_ad: "Убийца (физический урон)",
  fighter_ad: "Боец (физический урон)",
  fighter_ap: "Боец (магический урон)",
  tank: "Танк",
  support_tank: "Поддержка-танк",
  enchanter: "Поддержка-усилитель",
};

export const ARCHETYPE_HINTS: Record<Archetype, string> = {
  marksman: "Наносит постоянный урон обычными атаками с дальней дистанции. Слабый в начале, очень сильный с предметами.",
  mage: "Наносит урон умениями издалека. Сильный, пока держит дистанцию, но хрупкий.",
  assassin_ap: "Быстро подбирается к хрупкой цели и убивает её магическим уроном за одно комбо.",
  assassin_ad: "Быстро подбирается к хрупкой цели и убивает её физическим уроном за одно комбо.",
  fighter_ad: "Живучий боец ближнего боя: и наносит урон, и держит удар. Силён в долгих стычках.",
  fighter_ap: "Живучий боец ближнего боя с магическим уроном. Силён в долгих стычках.",
  tank: "Принимает урон на себя и начинает бои контролем. Команда наносит урон, пока враги бьют тебя.",
  support_tank: "Защищает стрелка на линии, ловит врагов контролем и начинает бои.",
  enchanter: "Лечит, ставит щиты и ускоряет союзников. Делает своего стрелка намного сильнее.",
};

/** Base archetype for champions whose Data Dragon tags would give the wrong answer. */
const OVERRIDES: Record<string, Archetype> = {
  // AP champions tagged as fighters, tanks or marksmen
  Mordekaiser: "fighter_ap", Gwen: "fighter_ap", Rumble: "fighter_ap", Lillia: "fighter_ap", Gragas: "fighter_ap",
  Galio: "fighter_ap", Kayle: "mage", Teemo: "mage", Kennen: "mage", Fiddlesticks: "mage", Karthus: "mage",
  Swain: "mage", Vladimir: "mage", Heimerdinger: "mage", Cassiopeia: "mage", Ryze: "mage", Taliyah: "mage",
  Brand: "mage", Zyra: "mage", Lux: "mage", Morgana: "mage", Xerath: "mage", Velkoz: "mage", Hwei: "mage",
  Mel: "mage", Annie: "mage", Neeko: "mage", Zoe: "mage", Veigar: "mage",
  // AP assassins
  Diana: "assassin_ap", Ekko: "assassin_ap", Evelynn: "assassin_ap", Kassadin: "assassin_ap",
  Katarina: "assassin_ap", Akali: "assassin_ap", Fizz: "assassin_ap", Leblanc: "assassin_ap",
  Nidalee: "assassin_ap", Elise: "assassin_ap", Sylas: "assassin_ap",
  // AD assassins
  Qiyana: "assassin_ad", Pyke: "assassin_ad", Talon: "assassin_ad", Zed: "assassin_ad", Khazix: "assassin_ad",
  Rengar: "assassin_ad", Kayn: "assassin_ad", Shaco: "assassin_ad", Naafiri: "assassin_ad", Locke: "assassin_ad",
  // crit melee carries build like marksmen
  Yasuo: "marksman", Yone: "marksman", Tryndamere: "marksman", Nilah: "marksman", Senna: "marksman",
  // tanks
  Amumu: "tank", Zac: "tank", Sejuani: "tank", Rammus: "tank", Maokai: "tank", Malphite: "tank", Ornn: "tank",
  Sion: "tank", Chogath: "tank", KSante: "tank", TahmKench: "tank", Poppy: "tank", Shen: "tank", Nunu: "tank",
  Skarner: "tank", DrMundo: "tank", Singed: "tank",
  // supports
  Thresh: "support_tank", Leona: "support_tank", Nautilus: "support_tank", Alistar: "support_tank",
  Braum: "support_tank", Rakan: "support_tank", Rell: "support_tank", Blitzcrank: "support_tank",
  Taric: "support_tank",
  Soraka: "enchanter", Sona: "enchanter", Lulu: "enchanter", Janna: "enchanter", Nami: "enchanter",
  Yuumi: "enchanter", Milio: "enchanter", Renata: "enchanter", Seraphine: "enchanter", Karma: "enchanter",
  Bard: "enchanter", Zilean: "enchanter", Ivern: "enchanter",
  // AD fighters with misleading tags
  Pantheon: "fighter_ad", Jayce: "fighter_ad", Gangplank: "fighter_ad", Volibear: "fighter_ad",
  Nocturne: "fighter_ad", Ambessa: "fighter_ad", Briar: "fighter_ad", Zaahen: "fighter_ad",
};

function fromTags(c: Champion): Archetype {
  const [main, second] = c.tags;
  const ap = c.info.magic > c.info.attack;
  const has = (t: string) => c.tags.includes(t);
  switch (main) {
    case "Marksman":
      return "marksman";
    case "Mage":
      if (second === "Fighter") return "fighter_ap";
      if (second === "Assassin") return "assassin_ap";
      return "mage";
    case "Assassin":
      return ap ? "assassin_ap" : "assassin_ad";
    case "Fighter":
      return ap ? "fighter_ap" : "fighter_ad";
    case "Tank":
      if (second === "Support") return "support_tank";
      return "tank";
    case "Support":
      if (has("Tank")) return "support_tank";
      if (has("Mage") && c.info.magic >= 8 && c.info.defense <= 4) return "mage";
      return "enchanter";
    default:
      return ap ? "mage" : "fighter_ad";
  }
}

/** Role-independent archetype of a champion. */
export function baseArchetype(c: Champion): Archetype {
  return OVERRIDES[c.id] ?? fromTags(c);
}

/**
 * Archetype for a champion in a given role. A tank on support plays as a support tank,
 * an enchanter in the mid lane plays as a mage, and so on.
 */
export function archetypeFor(c: Champion, role?: Role): Archetype {
  const base = baseArchetype(c);
  const r = role ?? championRoles(c.id, c.tags)[0];
  if (r === "support") {
    if (base === "tank") return "support_tank";
    return base;
  }
  if (base === "support_tank") return "tank";
  if (base === "enchanter" && r !== "jungle") return "mage";
  return base;
}

export function damageType(c: Champion): DamageType {
  switch (baseArchetype(c)) {
    case "marksman":
    case "assassin_ad":
    case "fighter_ad":
      return c.id === "Corki" || c.id === "Kaisa" ? "mixed" : "ad";
    case "mage":
    case "assassin_ap":
    case "fighter_ap":
    case "enchanter":
      return "ap";
    default: {
      const { attack, magic } = c.info;
      if (Math.abs(attack - magic) <= 2) return "mixed";
      return attack > magic ? "ad" : "ap";
    }
  }
}

/** Champions that heal themselves or allies a lot. Antiheal is worth buying against them. */
export const HEALERS = new Set([
  "Soraka", "Yuumi", "Sona", "Nami", "Milio", "Seraphine", "Renata", "Aatrox", "Vladimir", "Sylas", "DrMundo",
  "Warwick", "Swain", "Fiddlesticks", "Briar", "Illaoi", "Olaf", "Volibear", "Darius", "Gwen", "Trundle",
  "Nasus", "Kayn", "Belveth", "Samira", "Senna", "Viego", "Udyr", "Zac", "Maokai", "Mordekaiser", "Ambessa",
]);

/** Champions that turn invisible or camouflaged. */
export const STEALTH = new Set([
  "Evelynn", "Twitch", "Shaco", "Rengar", "Khazix", "MonkeyKing", "Akshan", "Vayne", "Pyke", "Talon", "Teemo",
  "Senna", "Kindred", "Neeko", "Nocturne", "Akali", "Qiyana", "Leblanc", "KogMaw",
]);

/** Champions with a lot of hard crowd control (stuns, roots, knock-ups, charms). */
export const HEAVY_CC = new Set([
  "Leona", "Nautilus", "Thresh", "Morgana", "Lux", "Amumu", "Sejuani", "Malzahar", "Lissandra", "Ashe", "Rell",
  "Alistar", "Annie", "Blitzcrank", "Maokai", "Zac", "Veigar", "Rakan", "Braum", "Taric", "TwistedFate", "Skarner", "Poppy", "Vi", "Warwick", "Galio", "Ornn", "Malphite", "Neeko", "Seraphine",
  "Zyra", "Sion", "Jax", "Lillia", "Rammus", "Nunu", "Bard", "Pantheon", "Ahri", "Evelynn", "Xerath", "Syndra",
  "Leblanc", "Renekton", "Mordekaiser", "Urgot", "KSante",
]);
