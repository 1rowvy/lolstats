// Heuristic build and rune engine. Our own rules, no scraping.
// Items, runes and summoner spells are referenced by ID with fallbacks. Every ID is checked against the
// current patch; missing ones are skipped and empty slots are filled by stats. Every pick has a reason.

import type { Champion, Item } from "./ddragon";
import { itemTier } from "./ddragon";
import type { GameData } from "./data";
import {
  archetypeFor,
  baseArchetype,
  damageType,
  HEALERS,
  HEAVY_CC,
  STEALTH,
  type Archetype,
} from "./archetype";
import { championRoles, type Role } from "../data/roles";
import type { GuideRunes, Reasoned, RoleGuide, SpellKey } from "../data/champions/types";

export interface Pick<T = string> {
  id: T;
  reason: string;
  /** chosen because of the enemy team */
  adapted?: boolean;
  /** how many to buy (potions) */
  count?: number;
}

export interface Build {
  archetype: Archetype;
  role: Role;
  start: Pick[];
  boots: Pick | null;
  /** first three legendary items, bought in this order */
  core: Pick[];
  /** legendary items 4 and 5 */
  late: Pick[];
  situational: Pick[];
  summoners: Pick[];
  /** what changed because of the enemies, in plain words */
  notes: string[];
}

type Choice = [id: string, reason: string];
/** A slot is a list of choices; the first one present in the current patch wins. */
type Slot = Choice[];

// ---------------------------------------------------------------------------------------------
// Default builds
// ---------------------------------------------------------------------------------------------

const POTION = "2003";
const CONTROL_WARD = "2055";

interface ArchetypeBuild {
  start: Slot;
  boots: Slot;
  core: Slot[];
  late: Slot[];
}

const BUILDS: Record<Archetype, ArchetypeBuild> = {
  marksman: {
    start: [["1055", "Клинок Дорана даёт силу атаки, здоровье и немного вампиризма: проще добивать миньонов и выживать на линии."]],
    boots: [["3006", "Наголенники берсерка дают скорость атаки: стрелок наносит урон обычными атаками, так что чем чаще бьёшь, тем больше урона."]],
    core: [
      [
        ["3032", "Сила атаки и скорость атаки, а шанс крита растёт сам, пока ты атакуешь."],
        ["6672", "Сила атаки и скорость атаки, каждая третья атака бьёт сильнее. Хороший первый предмет для стрелка."],
      ],
      [
        ["3031", "Грань Бесконечности сильно увеличивает урон критов. Самый большой скачок урона для стрелка."],
        ["6676", "Много силы атаки и шанс крита, добивает врагов с очень малым запасом здоровья."],
      ],
      [
        ["3036", "К середине игры враги покупают броню, без пробивания твой урон заметно падает."],
        ["3033", "Удобно, когда в команде врага есть лечение."],
      ],
    ],
    late: [
      [
        ["3046", "Скорость атаки, крит и щит при низком здоровье: помогает пережить нападение убийцы."],
        ["3094", "Дальность первой атаки и крит: можно бить врага, оставаясь дальше от него."],
      ],
      [["3072", "Много силы атаки и вампиризм: лечишься от каждого удара и получаешь щит сверх здоровья."]],
    ],
  },
  mage: {
    start: [["1056", "Кольцо Дорана даёт силу умений, здоровье и ману: можно чаще использовать умения на линии."]],
    boots: [["3020", "Сапоги чародея дают магическое пробивание: умения проходят сквозь сопротивление магии врага и бьют сильнее."]],
    core: [
      [
        ["6655", "Сила умений, мана и ускорение умений, а попадание умением добавляет урон рядом. Главный предмет для взрывного урона."],
        ["3118", "Сила умений, мана и ускорение абсолютного умения: R перезаряжается быстрее."],
      ],
      [
        ["4645", "Сила умений и пробивание, а урон по врагам с малым здоровьем усиливается: проще добивать."],
        ["4646", "Сила умений и скорость передвижения; если быстро нанести много урона, враг получает дополнительный урон."],
      ],
      [["3089", "Шляпа Рабадона увеличивает всю силу умений ещё на 30%: огромный прирост урона."]],
    ],
    late: [
      [["3157", "На 2.5 секунды становишься неуязвимым. Спасает от убийц и в командных боях."]],
      [["3135", "Нужно, когда враги покупают сопротивление магии."]],
    ],
  },
  assassin_ap: {
    start: [["1056", "Кольцо Дорана даёт силу умений, здоровье и ману: уверенный старт на линии."]],
    boots: [["3020", "Сапоги чародея дают магическое пробивание: комбо наносит больше урона."]],
    core: [
      [
        ["4646", "Сила умений и скорость; если быстро нанести много урона, враг получает ещё урон. Создан для убийц."],
        ["3152", "Можно подобраться к цели или догнать её."],
      ],
      [["4645", "Сила умений и пробивание, урон по раненым врагам усиливается: помогает закончить убийство."]],
      [["3089", "Шляпа Рабадона увеличивает всю силу умений: комбо убивает быстрее."]],
    ],
    late: [
      [["3157", "Прыгаешь в бой, делаешь комбо и становишься неуязвимым, пока враги бьют тебя."]],
      [["3135", "Магическое пробивание против врагов с сопротивлением магии."]],
    ],
  },
  assassin_ad: {
    start: [["1055", "Сила атаки и здоровье для линии."]],
    boots: [["3158", "Ионийские сапоги дают ускорение умений: комбо чаще готово."]],
    core: [
      [
        ["3142", "Смертоносность (пробивание брони для хрупких целей) и ускорение: можно быстро подбежать к цели."],
        ["6698", "Смертоносность и удар по области: помогает и в комбо, и при зачистке миньонов."],
      ],
      [
        ["6697", "Смертоносность, а за каждое убийство растёт сила атаки. Чем больше убиваешь, тем сильнее."],
        ["6692", "Смертоносность и урон после умений: хорошо для быстрого комбо."],
      ],
      [
        ["6694", "Пробивание брони и замедление раненых врагов: им сложнее убежать."],
        ["3814", "Щит от одного вражеского умения: можно войти в бой, не попав под контроль."],
      ],
    ],
    late: [
      [["3814", "Защищает, когда прыгаешь к цели."]],
      [["3026", "Можно рискнуть в бою."]],
    ],
  },
  fighter_ad: {
    start: [["1055", "Сила атаки, здоровье и вампиризм. Хорош для обменов уроном на линии."]],
    boots: [["3047", "Броня и меньше урона от обычных атак. Бойцы часто дерутся с врагами ближнего боя."]],
    core: [
      [
        ["6610", "Сила атаки, здоровье, а первая атака по чемпиону — крит, который лечит. Хорошо для коротких обменов."],
        ["3078", "Урон, здоровье, скорость атаки и ускорение."],
      ],
      [
        ["3071", "Сила атаки, здоровье, ускорение, а удары снижают броню врага: твой урон и урон команды растёт."],
        ["3161", "Сила атаки, здоровье и ускорение, уменьшает урон от чемпионов."],
      ],
      [["3053", "Испытание Стерака даёт здоровье, стойкость и щит при большом уроне: тебя сложно взорвать."]],
    ],
    late: [
      [["6333", "Часть урона приходит не сразу, а за убийство лечит: помогает выигрывать долгие драки."]],
      [
        ["3065", "Сопротивление магии, здоровье и усиление лечения. Хорошо, если у тебя есть вампиризм или лечение."],
        ["3026", "Ангел-хранитель воскрешает после смерти."],
      ],
    ],
  },
  fighter_ap: {
    start: [["1056", "Сила умений, здоровье и мана для линии."]],
    boots: [["3047", "Броня и меньше урона от обычных атак."]],
    core: [
      [
        ["4633", "Сила умений, здоровье и вампиризм умений; урон растёт, пока бой продолжается. Для долгих драк."],
        ["8010", "Сила умений и здоровье, умения снижают сопротивление магии врага."],
      ],
      [["6653", "Урон горением, особенно сильный против живучих врагов."]],
      [["3116", "Здоровье и замедление от умений. Враги не могут от тебя убежать."]],
    ],
    late: [
      [["3157", "Неуязвимость на 2.5 секунды, защита от урона."]],
      [["3089", "Шляпа Рабадона увеличивает силу умений."]],
    ],
  },
  tank: {
    start: [["1054", "Здоровье и его восстановление. Помогает пережить линию."]],
    boots: [["3047", "Броня и меньше урона от обычных атак."]],
    core: [
      [
        ["3068", "Броня, здоровье и постоянный урон вокруг тебя. Помогает чистить лес и миньонов."],
        ["6662", "Здоровье, броня и замедление от атак."],
      ],
      [["3084", "Очень много здоровья, которое растёт весь матч."]],
      [["6665", "Броня и сопротивление магии, а в долгом бою защита растёт. Универсальная защита."]],
    ],
    late: [
      [["4401", "Много сопротивления магии и скорость. Против магов."]],
      [["3075", "Броня и антихил для тех, кто бьёт тебя атаками."]],
    ],
  },
  support_tank: {
    start: [["3865", "Даёт золото за помощь и тотемы для обзора. Без него у поддержки почти не будет денег."]],
    boots: [["3111", "Сопротивление магии и меньше времени под контролем. Поддержка часто первой попадает под умения."]],
    core: [
      [["3190", "По нажатию даёт щит всем союзникам рядом. Спасает команду в бою."]],
      [["3050", "После абсолютного умения усиливает тебя и союзника."]],
      [["3109", "Часть урона по твоему стрелку получаешь ты. Защищает самого важного союзника."]],
    ],
    late: [
      [["6665", "Броня и сопротивление магии сразу, защита растёт в долгом бою."]],
      [["4401", "Сопротивление магии и скорость передвижения."]],
    ],
  },
  enchanter: {
    start: [["3865", "Даёт золото за помощь и тотемы для обзора. Без него у поддержки почти не будет денег."]],
    boots: [["3158", "Ускорение умений — щиты и лечение чаще готовы."]],
    core: [
      [
        ["6617", "Щиты и лечение сильнее и чаще, особенно на раненых союзников."],
        ["6620", "Урон и лечение союзникам от твоих умений."],
      ],
      [["3504", "Союзник, которого ты лечишь или защищаешь, атакует быстрее и сильнее."]],
      [["3107", "Лечит союзников в большой области даже издалека."]],
    ],
    late: [
      [["3222", "Снимает контроль с союзника. Спасает стрелка от оглушения."]],
      [["6616", "Твои щиты и лечение ускоряют союзников."]],
    ],
  },
};

const JUNGLE_PETS: Record<Archetype, Slot> = {
  tank: [["1103", "Травоящер даёт щит и усиливает живучесть. Танку важнее выжить и начать бой, чем нанести урон."]],
  support_tank: [["1103", "Травоящер даёт щит и усиливает живучесть."]],
  marksman: [["1101", "Огневолк усиливает урон по врагам: стрелку в лесу важно наносить урон."]],
  mage: [["1101", "Огневолк усиливает урон по врагам."]],
  assassin_ap: [["1101", "Огневолк добавляет урон по врагу: убийце важно быстро убить цель."]],
  assassin_ad: [["1101", "Огневолк добавляет урон по врагу: убийце важно быстро убить цель."]],
  fighter_ad: [["1102", "Быстрее ходишь по лесу и к линиям."]],
  fighter_ap: [["1102", "Быстрее ходишь по лесу и к линиям."]],
  enchanter: [["1103", "Травоящер даёт щит и усиливает живучесть."]],
};

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

function pickFirst(slot: Slot, items: Record<string, Item>, taken: Set<string>): Pick | null {
  for (const [id, reason] of slot) {
    if (id in items && !taken.has(id)) return { id, reason };
  }
  return null;
}

/** Tag weights used to fill a slot when none of its items exist in the current patch. */
const STAT_WEIGHTS: Record<Archetype, Record<string, number>> = {
  marksman: { CriticalStrike: 3, AttackSpeed: 3, Damage: 2, ArmorPenetration: 1, LifeSteal: 1 },
  mage: { SpellDamage: 3, MagicPenetration: 2, AbilityHaste: 1, Mana: 1 },
  assassin_ap: { SpellDamage: 3, MagicPenetration: 2, NonbootsMovement: 1 },
  assassin_ad: { Damage: 3, ArmorPenetration: 3, AbilityHaste: 1, NonbootsMovement: 1 },
  fighter_ad: { Damage: 2, Health: 2, AbilityHaste: 1, Armor: 1 },
  fighter_ap: { SpellDamage: 2, Health: 2, AbilityHaste: 1 },
  tank: { Health: 2, Armor: 2, SpellBlock: 2, AbilityHaste: 1 },
  support_tank: { Health: 2, Armor: 2, SpellBlock: 2, Aura: 2, AbilityHaste: 1 },
  enchanter: { ManaRegen: 2, AbilityHaste: 2, SpellDamage: 1, Health: 1 },
};

const TAG_NAMES: Record<string, string> = {
  CriticalStrike: "шанс крита", AttackSpeed: "скорость атаки", Damage: "сила атаки", ArmorPenetration: "пробивание брони",
  LifeSteal: "вампиризм", SpellDamage: "сила умений", MagicPenetration: "магическое пробивание",
  AbilityHaste: "ускорение умений", Mana: "мана", NonbootsMovement: "скорость передвижения", Health: "здоровье",
  Armor: "броня", SpellBlock: "сопротивление магии", Aura: "помощь союзникам", ManaRegen: "восстановление маны",
};

function fillByStats(archetype: Archetype, items: Record<string, Item>, taken: Set<string>): Pick | null {
  const w = STAT_WEIGHTS[archetype];
  let best: { item: Item; score: number } | null = null;
  for (const item of Object.values(items)) {
    if (taken.has(item.id) || itemTier(item) !== "legendary") continue;
    if (item.tags.includes("GoldPer")) continue;
    const score = item.tags.reduce((s, t) => s + (w[t] ?? 0), 0);
    if (!best || score > best.score || (score === best.score && item.gold.total < best.item.gold.total)) {
      best = { item, score };
    }
  }
  if (!best || best.score <= 0) return null;
  const stats = Object.keys(w)
    .filter((t) => best!.item.tags.includes(t))
    .map((t) => TAG_NAMES[t] ?? t)
    .slice(0, 3)
    .join(", ");
  return { id: best.item.id, reason: `Подобран автоматически по характеристикам, нужным этому типу чемпиона: ${stats}.` };
}

function names(champs: Champion[]): string {
  return champs.map((c) => c.name).join(", ");
}

// ---------------------------------------------------------------------------------------------
// Enemy analysis
// ---------------------------------------------------------------------------------------------

export interface EnemyProfile {
  ad: Champion[];
  ap: Champion[];
  healers: Champion[];
  tanks: Champion[];
  assassins: Champion[];
  cc: Champion[];
  stealth: Champion[];
}

export function analyzeEnemies(enemies: Champion[]): EnemyProfile {
  const p: EnemyProfile = { ad: [], ap: [], healers: [], tanks: [], assassins: [], cc: [], stealth: [] };
  for (const e of enemies) {
    const dt = damageType(e);
    if (dt === "ad") p.ad.push(e);
    if (dt === "ap") p.ap.push(e);
    const a = baseArchetype(e);
    if (a === "tank" || a === "support_tank") p.tanks.push(e);
    if (a === "assassin_ad" || a === "assassin_ap") p.assassins.push(e);
    if (HEALERS.has(e.id)) p.healers.push(e);
    if (HEAVY_CC.has(e.id)) p.cc.push(e);
    if (STEALTH.has(e.id)) p.stealth.push(e);
  }
  return p;
}

export type Family = "ad_carry" | "ad_bruiser" | "ap" | "tank" | "support";

export function family(a: Archetype): Family {
  switch (a) {
    case "marksman":
    case "assassin_ad":
      return "ad_carry";
    case "fighter_ad":
      return "ad_bruiser";
    case "mage":
    case "assassin_ap":
    case "fighter_ap":
      return "ap";
    case "tank":
      return "tank";
    default:
      return "support";
  }
}

/** Counter items per need, by item family, in fallback order. */
export const COUNTERS: Record<"antiheal" | "pen" | "armor" | "mr" | "antiburst" | "cleanse", Record<Family, string[]>> = {
  antiheal: {
    ad_carry: ["3033", "3123"],
    ad_bruiser: ["6609", "3123"],
    ap: ["3165", "3916"],
    tank: ["3075"],
    support: ["3165", "3916"],
  },
  pen: {
    ad_carry: ["3036", "6694"],
    ad_bruiser: ["3071", "6694"],
    ap: ["3135", "6653"],
    tank: [],
    support: [],
  },
  armor: {
    ad_carry: ["3026"],
    ad_bruiser: ["6333", "3026"],
    ap: ["3157"],
    tank: ["3143", "3110", "3075"],
    support: ["3109", "3190"],
  },
  mr: {
    ad_carry: ["3156", "3139"],
    ad_bruiser: ["3156", "3065"],
    ap: ["3102"],
    tank: ["4401", "2504", "3065"],
    support: ["3190", "3222"],
  },
  antiburst: {
    ad_carry: ["3026", "3046"],
    ad_bruiser: ["3053", "6333"],
    ap: ["3157", "3102"],
    tank: ["6665", "3084"],
    support: ["3190", "3222"],
  },
  cleanse: {
    ad_carry: ["3139", "3140"],
    ad_bruiser: ["3139"],
    ap: [],
    tank: [],
    support: ["3222"],
  },
};

export const COUNTER_REASON: Record<keyof typeof COUNTERS, (champs: Champion[]) => string> = {
  antiheal: (c) =>
    `Антихил (Раны) режет лечение врага на 40%. Против ${names(c)}: без него они восстанавливают здоровье быстрее, чем ты наносишь урон.`,
  pen: (c) => `Пробивание: у врага танки (${names(c)}) с большой бронёй или сопротивлением магии. Без пробивания урон по ним очень слабый.`,
  armor: (c) => `Защита от физического урона: большая часть урона врагов физическая (${names(c)}).`,
  mr: (c) => `Защита от магии: большая часть урона врагов магическая (${names(c)}).`,
  antiburst: (c) => `Защита от убийц (${names(c)}): они пытаются убить тебя одним комбо, этот предмет даёт пережить его.`,
  cleanse: (c) => `Снимает контроль: у врагов много оглушений и обездвиживаний (${names(c)}). Освобождаешься и убегаешь или продолжаешь бой.`,
};

export interface Need {
  kind: keyof typeof COUNTERS;
  champs: Champion[];
}

export function enemyNeeds(p: EnemyProfile): Need[] {
  const needs: Need[] = [];
  if (p.assassins.length >= 2) needs.push({ kind: "antiburst", champs: p.assassins });
  if (p.healers.length >= 2 || p.healers.some((h) => ["Soraka", "Yuumi", "Aatrox", "Vladimir", "DrMundo", "Warwick", "Sylas"].includes(h.id)))
    needs.push({ kind: "antiheal", champs: p.healers });
  if (p.tanks.length >= 2) needs.push({ kind: "pen", champs: p.tanks });
  if (p.ad.length >= 3 && p.ad.length > p.ap.length) needs.push({ kind: "armor", champs: p.ad });
  if (p.ap.length >= 3 && p.ap.length > p.ad.length) needs.push({ kind: "mr", champs: p.ap });
  if (p.cc.length >= 3) needs.push({ kind: "cleanse", champs: p.cc });
  return needs;
}

// ---------------------------------------------------------------------------------------------
// Summoner spells
// ---------------------------------------------------------------------------------------------

const FLASH = "4";
const IGNITE = "14";
const TELEPORT = "12";
const HEAL = "7";
const EXHAUST = "3";
const SMITE = "11";
const CLEANSE = "1";
const BARRIER = "21";

const SPELL_REASONS: Record<string, string> = {
  [FLASH]: "Мгновенный короткий прыжок. Спасает от смерти или помогает догнать врага. Берут почти все.",
  [SMITE]: "Обязательна в лесу: без неё лесные монстры убиваются медленно, и нельзя забрать дракона или Барона.",
  [TELEPORT]: "После покупки быстро возвращаешься на линию и можешь прилететь на помощь команде.",
  [IGNITE]: "Урон со временем и меньше лечения у цели. Помогает добить врага.",
  [HEAL]: "Лечит тебя и союзника и ускоряет вас обоих. Стрелок хрупкий, это помогает выжить.",
  [EXHAUST]: "Замедляет врага и уменьшает его урон. Спасает союзника от убийцы.",
  [CLEANSE]: "Снимает с тебя контроль.",
  [BARRIER]: "Щит на короткое время: переживаешь взрывной урон.",
};

function summonersFor(
  role: Role,
  archetype: Archetype,
  p: EnemyProfile | null,
  available: Record<string, unknown>,
  hand?: Reasoned<string>[],
): Pick[] {
  let second: string;
  let reason: string | undefined;
  let first: [string, string] = [FLASH, SPELL_REASONS[FLASH]];
  let secondReason: string | undefined;
  const handOk = hand?.filter((s) => s.id in available) ?? [];
  if (handOk.length === 2) {
    first = [handOk[0].id, handOk[0].reason];
    second = handOk[1].id;
    secondReason = handOk[1].reason;
  } else if (role === "jungle") second = SMITE;
  else if (role === "top") second = TELEPORT;
  else if (role === "mid") second = archetype === "assassin_ad" || archetype === "assassin_ap" ? IGNITE : TELEPORT;
  else if (role === "bot") second = HEAL;
  else second = archetype === "enchanter" ? EXHAUST : IGNITE;

  if (p && role === "support" && p.assassins.length >= 2 && second !== EXHAUST && first[0] !== EXHAUST) {
    second = EXHAUST;
    reason = `Изнурение против убийц (${names(p.assassins)}): уменьшает их урон, и твой стрелок переживёт нападение.`;
  }
  if (p && role === "bot" && p.cc.length >= 4 && first[0] !== CLEANSE) {
    second = CLEANSE;
    reason = `Очищение: у врагов очень много контроля (${names(p.cc)}). Сняв оглушение, ты успеешь убежать.`;
  }

  const out: Pick[] = [];
  for (const [id, r] of [first, [second, reason ?? secondReason ?? SPELL_REASONS[second]]] as const) {
    if (id in available) out.push({ id, reason: r, adapted: r === reason && reason !== undefined });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------------------------

/** Hand-written picks go first in each slot; the archetype defaults stay as fallbacks. */
function withHand(defaults: Slot[], hand: Reasoned<string>[] | undefined): Slot[] {
  if (!hand?.length) return defaults;
  const n = Math.max(defaults.length, hand.length);
  return Array.from({ length: n }, (_, i) => [...(hand[i] ? [[hand[i].id, hand[i].reason] as Choice] : []), ...(defaults[i] ?? [])]);
}

/**
 * Build for a champion in a role. `hand` is the role part of a hand-written guide: its items replace the
 * archetype defaults where they exist in the current patch, then the enemy adaptation runs on top.
 */
export function buildFor(data: GameData, champ: Champion, role?: Role, enemies: Champion[] = [], hand?: RoleGuide): Build {
  const r = role ?? championRoles(champ.id, champ.tags)[0];
  const archetype = archetypeFor(champ, r);
  const hb = hand?.build;
  const base = BUILDS[archetype];
  const def: ArchetypeBuild = {
    start: base.start,
    boots: hb?.boots ? [[hb.boots.id, hb.boots.reason], ...base.boots] : base.boots,
    core: withHand(base.core, hb?.core),
    late: withHand(base.late, hb?.full),
  };
  const items = data.items;
  const taken = new Set<string>();
  const notes: string[] = [];
  const profile = enemies.length ? analyzeEnemies(enemies) : null;

  // Start
  const start: Pick[] = [];
  const handStart = hb?.start?.filter((s) => s.id in items) ?? [];
  if (handStart.length) {
    start.push(...handStart.map((s) => ({ id: s.id, reason: s.reason, count: s.count })));
  } else if (r === "jungle") {
    const pet = pickFirst(JUNGLE_PETS[archetype], items, taken) ?? pickFirst(JUNGLE_PETS.fighter_ad, items, taken);
    if (pet) start.push(pet);
  } else if (r === "support" && archetype !== "support_tank" && archetype !== "enchanter") {
    const atlas = pickFirst(BUILDS.enchanter.start, items, taken);
    if (atlas) start.push(atlas);
  } else {
    const first = pickFirst(def.start, items, taken);
    if (first) start.push(first);
  }
  if (POTION in items && !start.some((s) => s.id === POTION)) {
    const count = r === "support" || r === "jungle" ? 1 : start[0]?.id === "1056" ? 2 : 1;
    start.push({
      id: POTION,
      count,
      reason: "Зелья здоровья лечат на линии и позволяют дольше не возвращаться на базу.",
    });
  }
  start.forEach((s) => taken.add(s.id));

  // Boots
  let boots = pickFirst(def.boots, items, taken);
  if (profile && archetype !== "marksman") {
    const adHeavy = profile.ad.length >= 3 && profile.ad.length > profile.ap.length;
    const apHeavy = profile.ap.length >= 3 && profile.ap.length > profile.ad.length;
    const ccHeavy = profile.cc.length >= 3;
    let want: Choice | null = null;
    if (adHeavy && !(ccHeavy && profile.cc.length >= 4)) {
      want = ["3047", `Бронированные сапоги: у врагов много физического урона (${names(profile.ad)}), броня и защита от атак уменьшают его.`];
    } else if (apHeavy || ccHeavy) {
      const who = ccHeavy ? profile.cc : profile.ap;
      want = [
        "3111",
        ccHeavy
          ? `Поступь Меркурия: у врагов много контроля (${names(who)}), стойкость сокращает время оглушений и замедлений.`
          : `Поступь Меркурия: у врагов много магического урона (${names(who)}), сапоги дают сопротивление магии.`,
      ];
    }
    if (want && want[0] in items && want[0] !== boots?.id) {
      boots = { id: want[0], reason: want[1], adapted: true };
      notes.push("Ботинки заменены под состав врагов.");
    }
  }
  if (boots) taken.add(boots.id);

  // Core: three items in order
  const core: Pick[] = [];
  for (const slot of def.core) {
    const p = pickFirst(slot, items, taken) ?? fillByStats(archetype, items, taken);
    if (p) {
      core.push(p);
      taken.add(p.id);
    }
  }

  // Late defaults
  const lateDefaults: Pick[] = [];
  for (const slot of def.late) {
    const p = pickFirst(slot, items, taken) ?? fillByStats(archetype, items, taken);
    if (p) {
      lateDefaults.push(p);
      taken.add(p.id);
    }
  }

  // Enemy adaptation: counter items replace late slots, in priority order
  const situational: Pick[] = [];
  const handSituational = (hb?.situational ?? []).filter((s) => s.id in items);
  const counters: Pick[] = [];
  if (profile) {
    const fam = family(archetype);
    for (const need of enemyNeeds(profile)) {
      const id = COUNTERS[need.kind][fam].find((i) => i in items && !counters.some((c) => c.id === i) && !core.some((c) => c.id === i));
      if (!id) continue;
      // Already in the default late items: keep it, but explain why it matters now.
      const existing = lateDefaults.find((p) => p.id === id);
      if (existing) {
        existing.reason = `${COUNTER_REASON[need.kind](need.champs)} ${existing.reason}`;
        existing.adapted = true;
        continue;
      }
      counters.push({ id, reason: COUNTER_REASON[need.kind](need.champs), adapted: true });
    }
  }
  const late: Pick[] = [];
  const pool = [...counters];
  // Adapted defaults stay; counters fill the remaining late slots first.
  const keep = lateDefaults.filter((p) => p.adapted);
  const rest = lateDefaults.filter((p) => !p.adapted);
  late.push(...keep);
  while (late.length < 2 && pool.length) late.push(pool.shift()!);
  while (late.length < 2 && rest.length) late.push(rest.shift()!);
  situational.push(...pool, ...rest);
  for (const s of handSituational) {
    if (!late.some((p) => p.id === s.id) && !core.some((p) => p.id === s.id) && !situational.some((p) => p.id === s.id)) {
      situational.push({ id: s.id, reason: s.reason });
      taken.add(s.id);
    }
  }
  if (counters.length) notes.push("Поздние предметы подобраны под состав врагов.");

  if (profile && profile.stealth.length && CONTROL_WARD in items) {
    situational.unshift({
      id: CONTROL_WARD,
      adapted: true,
      reason: `Тотем контроля показывает невидимых врагов рядом с собой (${names(profile.stealth)}). Носи один всегда.`,
    });
    if (r === "support" || r === "jungle") {
      notes.push("Против невидимых врагов поменяй аксессуар на Лупу оракула: она временно показывает скрытые тотемы и ловушки.");
    }
  }

  // Generic situational suggestions for this archetype (without enemies)
  if (!profile) {
    const fam = family(archetype);
    const add = (kind: keyof typeof COUNTERS, text: string) => {
      const id = COUNTERS[kind][fam].find((i) => i in items && !taken.has(i) && !situational.some((s) => s.id === i));
      if (id) situational.push({ id, reason: text });
    };
    add("antiheal", "Если у врагов много лечения: антихил (Раны) режет его на 40%.");
    add("antiburst", "Если тебя убивают одним комбо: этот предмет помогает пережить взрывной урон.");
    add("pen", "Если у врагов несколько танков: пробивание нужно, чтобы наносить им урон.");
    add("mr", "Если у врагов много магов: защита от магического урона.");
    add("cleanse", "Если у врагов много контроля: снимает оглушения.");
  }

  const summoners = summonersFor(r, archetype, profile, data.summoners, hand?.summoners);
  if (summoners.some((s) => s.adapted)) notes.push("Заклинание призывателя заменено под состав врагов.");

  return { archetype, role: r, start, boots, core, late, situational, summoners, notes };
}

// ---------------------------------------------------------------------------------------------
// Runes
// ---------------------------------------------------------------------------------------------

export interface RunePage {
  primaryTree: number;
  keystone: Pick<number>;
  primary: Pick<number>[];
  secondaryTree: number;
  secondary: Pick<number>[];
  shards: Pick<number>[];
}

type RuneChoice = [id: number, reason: string];

interface RuneTemplate {
  primaryTree: number;
  keystone: RuneChoice;
  /** one per row 1..3 */
  primary: [RuneChoice, RuneChoice, RuneChoice];
  secondaryTree: number;
  /** [row, choice] — rows must differ */
  secondary: [[number, RuneChoice], [number, RuneChoice]];
  shards: [RuneChoice, RuneChoice, RuneChoice];
}

const PRECISION = 8000;
const DOMINATION = 8100;
const SORCERY = 8200;
const RESOLVE = 8400;
const INSPIRATION = 8300;

export const SHARDS: Record<number, { name: string; icon: string }> = {
  5008: { name: "Адаптивная сила", icon: "perk-images/StatMods/StatModsAdaptiveForceIcon.png" },
  5005: { name: "Скорость атаки", icon: "perk-images/StatMods/StatModsAttackSpeedIcon.png" },
  5007: { name: "Ускорение умений", icon: "perk-images/StatMods/StatModsCDRScalingIcon.png" },
  5010: { name: "Скорость передвижения", icon: "perk-images/StatMods/StatModsMovementSpeedIcon.png" },
  5001: { name: "Здоровье, растущее с уровнем", icon: "perk-images/StatMods/StatModsHealthPlusIcon.png" },
  5011: { name: "Здоровье", icon: "perk-images/StatMods/StatModsHealthScalingIcon.png" },
  5013: { name: "Стойкость и сопротивление замедлению", icon: "perk-images/StatMods/StatModsTenacityIcon.png" },
};

/** Allowed shard ids for each of the three shard rows. */
export const SHARD_ROWS: number[][] = [
  [5008, 5005, 5007],
  [5008, 5010, 5001],
  [5011, 5013, 5001],
];

const S_ADAPTIVE: RuneChoice = [5008, "Немного урона (атаки или умений, что тебе нужнее)."];
const S_AS: RuneChoice = [5005, "Стрелок бьёт чаще."];
const S_HASTE: RuneChoice = [5007, "Умения чаще готовы."];
const S_HP: RuneChoice = [5011, "Немного живучести на линии."];
const S_HP_SCALE: RuneChoice = [5001, "Здоровье, которое растёт с уровнем: танку важно много здоровья."];

const INSP_BOOTS: [number, RuneChoice] = [1, [8304, "Бесплатные ботинки на 12-й минуте, можно потратить золото на другое."]];
const INSP_BISCUIT: [number, RuneChoice] = [2, [8345, "Печенья восстанавливают здоровье и ману на линии."]];
const INSP_COSMIC: [number, RuneChoice] = [3, [8347, "Заклинания призывателя и предметы перезаряжаются быстрее."]];

const RUNES: Record<Archetype, RuneTemplate> = {
  marksman: {
    primaryTree: PRECISION,
    keystone: [8008, "Чем дольше атакуешь, тем быстрее бьёшь. Стрелку важно долго стоять и бить."],
    primary: [
      [9111, "Лечит после убийства. Помогает выжить в командном бою."],
      [9104, "Рвение даёт скорость атаки за убийства и помощь."],
      [8014, "Больше урона по раненым врагам. Проще добивать."],
    ],
    secondaryTree: INSPIRATION,
    secondary: [INSP_BOOTS, INSP_BISCUIT],
    shards: [S_AS, S_ADAPTIVE, S_HP],
  },
  mage: {
    primaryTree: SORCERY,
    keystone: [8229, "Попал умением во врага — сверху падает комета с уроном. Наказывает врага на линии издалека."],
    primary: [
      [8226, "За попадания умениями растёт запас маны. Меньше проблем с маной."],
      [8210, "Ускорение умений на 5-м и 8-м уровнях."],
      [8237, "Попадание умением поджигает врага, лишний урон на линии."],
    ],
    secondaryTree: INSPIRATION,
    secondary: [INSP_BOOTS, INSP_BISCUIT],
    shards: [S_HASTE, S_ADAPTIVE, S_HP],
  },
  assassin_ap: {
    primaryTree: DOMINATION,
    keystone: [8112, "Три разных удара по чемпиону — взрыв дополнительного урона. Усиливает быстрое комбо."],
    primary: [
      [8143, "После рывка или выхода из невидимости бьёшь сильнее."],
      [8140, "Дополнительная сила за убийства и помощь."],
      [8135, "Дополнительное золото за убийства. Убийца много убивает."],
    ],
    secondaryTree: SORCERY,
    secondary: [
      [1, [8226, "Больше маны для комбо."]],
      [3, [8237, "Лишний урон на линии."]],
    ],
    shards: [S_ADAPTIVE, S_ADAPTIVE, S_HP],
  },
  assassin_ad: {
    primaryTree: DOMINATION,
    keystone: [8112, "Три разных удара по чемпиону — взрыв дополнительного урона. Усиливает быстрое комбо."],
    primary: [
      [8143, "После рывка бьёшь сильнее."],
      [8140, "Дополнительная сила за убийства и помощь."],
      [8135, "Дополнительное золото за убийства."],
    ],
    secondaryTree: PRECISION,
    secondary: [
      [1, [9111, "Лечит после убийства, проще уйти живым."]],
      [3, [8014, "Больше урона по раненым."]],
    ],
    shards: [S_ADAPTIVE, S_ADAPTIVE, S_HP],
  },
  fighter_ad: {
    primaryTree: PRECISION,
    keystone: [8010, "Чем дольше дерёшься, тем сильнее бьёшь и лечишься. Для долгих драк бойца."],
    primary: [
      [9111, "Лечит после убийства."],
      [9104, "Рвение даёт скорость атаки."],
      [8299, "Больше урона, когда у тебя мало здоровья."],
    ],
    secondaryTree: RESOLVE,
    secondary: [
      [2, [8444, "Восстанавливает здоровье после урона от чемпиона. Помогает на линии."]],
      [3, [8242, "Меньше времени под контролем."]],
    ],
    shards: [S_ADAPTIVE, S_ADAPTIVE, S_HP],
  },
  fighter_ap: {
    primaryTree: PRECISION,
    keystone: [8010, "Чем дольше дерёшься, тем сильнее бьёшь и лечишься."],
    primary: [
      [9111, "Лечит после убийства."],
      [9105, "Стремительность даёт ускорение умений."],
      [8299, "Больше урона при малом здоровье."],
    ],
    secondaryTree: RESOLVE,
    secondary: [
      [2, [8444, "Восстанавливает здоровье после урона."]],
      [3, [8242, "Меньше времени под контролем."]],
    ],
    shards: [S_ADAPTIVE, S_ADAPTIVE, S_HP],
  },
  tank: {
    primaryTree: RESOLVE,
    keystone: [8437, "Атака по чемпиону в бою наносит урон, лечит и навсегда даёт здоровье."],
    primary: [
      [8446, "Быстрее ломаешь башни."],
      [8429, "Через 12 минут дополнительная броня и сопротивление магии."],
      [8451, "Здоровье растёт за убитых рядом миньонов и монстров."],
    ],
    secondaryTree: INSPIRATION,
    secondary: [INSP_BOOTS, INSP_COSMIC],
    shards: [S_ADAPTIVE, S_HP_SCALE, S_HP],
  },
  support_tank: {
    primaryTree: RESOLVE,
    keystone: [8439, "После контроля врага ты получаешь много брони и сопротивления магии, затем взрыв урона."],
    primary: [
      [8401, "Щит от союзника или предмета делает следующую атаку сильнее."],
      [8473, "Меньше урона от следующих ударов врага после попадания."],
      [8242, "Меньше времени под контролем."],
    ],
    secondaryTree: INSPIRATION,
    secondary: [INSP_BISCUIT, INSP_COSMIC],
    shards: [S_HASTE, S_HP_SCALE, S_HP],
  },
  enchanter: {
    primaryTree: SORCERY,
    keystone: [8214, "Дух летит к врагу с уроном или к союзнику со щитом. Работает от каждого твоего умения."],
    primary: [
      [8226, "Больше маны для щитов и лечения."],
      [8210, "Ускорение умений на 5-м и 8-м уровнях."],
      [8237, "Лишний урон по врагу на линии."],
    ],
    secondaryTree: RESOLVE,
    secondary: [
      [1, [8463, "Когда замедляешь врага, союзники лечатся, атакуя его."]],
      [3, [8453, "Твои щиты и лечение сильнее."]],
    ],
    shards: [S_HASTE, S_ADAPTIVE, S_HP],
  },
};

/** Jungle and mid assassins: small tweaks on top of the archetype page. */
function runeTemplate(archetype: Archetype, role: Role): RuneTemplate {
  const t = RUNES[archetype];
  if (archetype === "tank" && role === "jungle") {
    return {
      ...t,
      keystone: [8439, "После контроля врага ты получаешь много защиты, затем взрыв урона. Лучше всего танку в лесу."],
    };
  }
  if (archetype === "support_tank" && role !== "support") return runeTemplate("tank", role);
  return t;
}

function resolveRune(
  data: GameData,
  treeId: number,
  slot: number,
  choice: RuneChoice,
): Pick<number> | null {
  const [id, reason] = choice;
  const r = data.runes[id];
  if (r && r.treeId === treeId && r.slot === slot) return { id, reason };
  // Fallback: first rune of that row in that tree.
  const tree = data.runeTrees.find((t) => t.id === treeId);
  const fallback = tree?.slots[slot]?.runes[0];
  if (!fallback) return null;
  return { id: fallback.id, reason: `Руна подобрана автоматически: прежняя рекомендация исчезла из игры в этом патче.` };
}

function handTemplate(data: GameData, g: GuideRunes): RuneTemplate | null {
  const row = (id: number, tree: number) => (data.runes[id]?.treeId === tree ? data.runes[id].slot : -1);
  const primary = g.primary.map((p): RuneChoice => [p.id, p.reason]);
  const secondary = g.secondary.map((p): [number, RuneChoice] => [row(p.id, g.secondaryTree), [p.id, p.reason]]);
  if (primary.length !== 3 || secondary.length !== 2 || secondary.some(([r]) => r < 1)) return null;
  return {
    primaryTree: g.primaryTree,
    keystone: [g.keystone.id, g.keystone.reason],
    primary: primary as RuneTemplate["primary"],
    secondaryTree: g.secondaryTree,
    secondary: secondary as RuneTemplate["secondary"],
    shards: (g.shards?.length === 3 ? g.shards.map((s): RuneChoice => [s.id, s.reason]) : [S_ADAPTIVE, S_ADAPTIVE, S_HP]) as RuneTemplate["shards"],
  };
}

export function runesFor(data: GameData, champ: Champion, role?: Role, hand?: GuideRunes): RunePage {
  const r = role ?? championRoles(champ.id, champ.tags)[0];
  const t = (hand && handTemplate(data, hand)) || runeTemplate(archetypeFor(champ, r), r);
  const keystone = resolveRune(data, t.primaryTree, 0, t.keystone);
  const primary = t.primary.map((c, i) => resolveRune(data, t.primaryTree, i + 1, c)).filter(Boolean) as Pick<number>[];
  const secondary = t.secondary.map(([row, c]) => resolveRune(data, t.secondaryTree, row, c)).filter(Boolean) as Pick<number>[];
  const shards = t.shards.map(([id, reason], row) =>
    SHARD_ROWS[row].includes(id) ? { id, reason } : { id: SHARD_ROWS[row][0], reason },
  );
  return {
    primaryTree: t.primaryTree,
    keystone: keystone ?? { id: 0, reason: "" },
    primary,
    secondaryTree: t.secondaryTree,
    secondary,
    shards,
  };
}

// ---------------------------------------------------------------------------------------------
// Skill order
// ---------------------------------------------------------------------------------------------

export interface SkillOrder {
  /** key leveled at levels 1..18 */
  levels: SpellKey[];
  /** basic abilities in max order */
  maxOrder: SpellKey[];
  reason: string;
}

const KEYS: SpellKey[] = ["Q", "W", "E", "R"];

function firstNumber(s: string): number {
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 10;
}

function scoreSpell(champ: Champion, idx: number, archetype: Archetype): { score: number; why: string } {
  const s = champ.spells[idx];
  const tip = s.tooltip;
  const damage = /<(magicDamage|physicalDamage|trueDamage)>/.test(tip);
  const support = /<(healing|shield)>/.test(tip);
  const cd = firstNumber(s.cooldownBurn);
  let score = 0;
  const why: string[] = [];
  const isSupport = archetype === "enchanter";
  const isTank = archetype === "tank" || archetype === "support_tank";
  if (damage) {
    score += isSupport ? 1 : isTank ? 2 : 3;
    why.push("наносит урон");
  }
  if (support) {
    score += isSupport ? 4 : 1;
    why.push("лечит или даёт щит");
  }
  // Cheap, short-cooldown spells get more value from extra ranks.
  if (cd <= 6) {
    score += 2;
    why.push("быстро перезаряжается");
  } else if (cd <= 10) {
    score += 1;
  }
  // Tie-break: Q, then E, then W (W is most often a utility spell).
  score += [0.3, 0.1, 0.2, 0][idx];
  return { score, why: why.join(" и ") || "даёт полезный эффект" };
}

/** Skill order from a hand-written guide; the max order is derived from when each ability is finished. */
export function skillOrderFromLevels(levels: SpellKey[], reason: string): SkillOrder {
  const counts: Record<SpellKey, number> = { Q: 0, W: 0, E: 0, R: 0 };
  const doneAt: Partial<Record<SpellKey, number>> = {};
  levels.forEach((k, i) => {
    counts[k] += 1;
    if (counts[k] === 5) doneAt[k] = i;
  });
  const maxOrder = (["Q", "W", "E"] as SpellKey[]).sort((a, b) => (doneAt[a] ?? 99) - (doneAt[b] ?? 99));
  return { levels, maxOrder, reason };
}

export function skillOrderFor(champ: Champion, archetype: Archetype): SkillOrder {
  const maxRank = champ.spells.map((s) => s.maxrank);
  const rMax = maxRank[3];
  // Udyr-like: R is a regular ability with as many ranks as the others.
  const rIsBasic = rMax >= 5;
  // Jayce, Elise, Nidalee, Karma: R is learned automatically at level 1.
  const rAuto = !rIsBasic && rMax !== 3;

  const scored = (rIsBasic ? [0, 1, 2, 3] : [0, 1, 2])
    .map((i) => ({ i, ...scoreSpell(champ, i, archetype) }))
    .sort((a, b) => b.score - a.score);
  const basics = scored.filter((b) => b.i !== 3);
  const maxOrder = basics.map((b) => KEYS[b.i]);
  const priority = scored.map((b) => b.i);

  const ranks = [0, 0, 0, 0];
  const levels: SpellKey[] = [];
  const allowed = (i: number, lvl: number) => ranks[i] < maxRank[i] && 2 * (ranks[i] + 1) - 1 <= lvl;
  const ultNow = (lvl: number) => {
    if (rIsBasic) return false;
    if (rMax === 1) return false; // Jayce: one automatic rank, every level goes to basics
    return lvl === 6 || lvl === 11 || lvl === 16;
  };

  for (let lvl = 1; lvl <= 18; lvl++) {
    let pick: number | undefined;
    if (ultNow(lvl)) pick = 3;
    else if (lvl <= 3) pick = priority.find((i) => ranks[i] === 0 && allowed(i, lvl));
    pick ??= priority.find((i) => allowed(i, lvl));
    pick ??= priority.find((i) => ranks[i] < maxRank[i]);
    if (pick === undefined) break;
    ranks[pick] += 1;
    levels.push(KEYS[pick]);
  }

  const top = basics[0];
  const spellName = (i: number) => `${KEYS[i]} (${champ.spells[i].name})`;
  const ultText = rIsBasic
    ? "У этого чемпиона R работает как обычное умение и качается наравне с остальными."
    : rAuto
      ? "R у этого чемпиона есть с первого уровня автоматически" + (rMax > 1 ? " и усиливается на 6, 11 и 16 уровнях." : ".")
      : "Абсолютное умение R качай на 6, 11 и 16 уровнях, как только это возможно: это самое сильное умение.";
  const reason =
    `На первых трёх уровнях возьми по одному умению, чтобы у тебя были все инструменты. ` +
    `Потом в первую очередь максимально прокачай ${spellName(top.i)}: оно ${top.why}, и каждый новый уровень заметно его усиливает. ` +
    `Затем ${spellName(basics[1].i)}, последним ${spellName(basics[2].i)}. ${ultText}` +
    ` Это автоматический порядок по описанию умений, он может отличаться от лучшего для этого чемпиона.`;

  return { levels, maxOrder, reason };
}
