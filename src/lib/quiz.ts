// Quiz question generators. Everything comes from Data Dragon and our build engine, so questions
// stay correct when the patch changes.

import type { GameData } from "./data";
import type { Champion } from "./ddragon";
import { itemTier, stripHtml } from "./ddragon";
import { archetypeFor, baseArchetype, damageType, HEALERS } from "./archetype";
import { analyzeEnemies, buildFor, COUNTER_REASON, COUNTERS, enemyNeeds, family } from "./builds";

export type QuizId = "ability" | "key" | "champion" | "price" | "counter";

export const QUIZZES: { id: QuizId; title: string; text: string }[] = [
  { id: "ability", title: "Чья способность?", text: "По иконке и названию умения угадай чемпиона." },
  { id: "key", title: "Какая клавиша?", text: "На какой клавише это умение: Q, W, E, R или пассивное?" },
  { id: "champion", title: "Узнай чемпиона", text: "Угадай чемпиона по кусочку его картинки." },
  { id: "price", title: "Сколько стоит предмет?", text: "Полная цена предмета в золоте." },
  { id: "counter", title: "Что собрать против этих врагов?", text: "Выбери предмет, который лучше всего подходит против состава врагов." },
];

export type Visual =
  | { kind: "spell"; champ: Champion; index: number; showChampion: boolean }
  | { kind: "splash"; champ: Champion; x: number; y: number }
  | { kind: "item"; id: string }
  | { kind: "team"; me: Champion; enemies: Champion[] };

export interface Option {
  id: string;
  label: string;
  champ?: Champion;
  item?: string;
}

export interface Question {
  prompt: string;
  visual: Visual;
  options: Option[];
  answer: string;
  explain: string;
}

type Rng = () => number;

const pick = <T>(list: readonly T[], rng: Rng): T => list[Math.floor(rng() * list.length)];

function shuffle<T>(list: T[], rng: Rng): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** `n` distinct random elements that pass `ok` and are not in `exclude`. */
function sample<T>(list: readonly T[], n: number, rng: Rng, ok: (x: T) => boolean = () => true, exclude: T[] = []): T[] {
  return shuffle(
    list.filter((x) => ok(x) && !exclude.includes(x)),
    rng,
  ).slice(0, n);
}

const KEYS = ["Q", "W", "E", "R"];
const keyLabel = (i: number) => (i < 0 ? "Пассивное" : KEYS[i]);

/** Champions to compare against: same main class first, so options are not too obvious. */
function similarChampions(data: GameData, champ: Champion, n: number, rng: Rng): Champion[] {
  const same = sample(data.championList, n, rng, (c) => c.id !== champ.id && c.tags[0] === champ.tags[0]);
  const rest = sample(data.championList, n - same.length, rng, (c) => c.id !== champ.id && !same.includes(c));
  return [...same, ...rest];
}

function champOptions(champs: Champion[], rng: Rng): Option[] {
  return shuffle(
    champs.map((c) => ({ id: c.id, label: c.name, champ: c })),
    rng,
  );
}

function abilityQuestion(data: GameData, rng: Rng): Question {
  const champ = pick(data.championList, rng);
  const index = Math.floor(rng() * 4);
  const spell = champ.spells[index];
  return {
    prompt: `Чьё это умение: «${spell.name}»?`,
    visual: { kind: "spell", champ, index, showChampion: false },
    options: champOptions([champ, ...similarChampions(data, champ, 3, rng)], rng),
    answer: champ.id,
    explain: `«${spell.name}» — умение ${KEYS[index]} чемпиона ${champ.name}.`,
  };
}

function keyQuestion(data: GameData, rng: Rng): Question {
  const champ = pick(data.championList, rng);
  const index = rng() < 0.15 ? -1 : Math.floor(rng() * 4);
  const name = index < 0 ? champ.passive.name : champ.spells[index].name;
  const desc = stripHtml(index < 0 ? champ.passive.description : champ.spells[index].description);
  return {
    prompt: `${champ.name}: на какой клавише «${name}»?`,
    visual: { kind: "spell", champ, index, showChampion: true },
    options: [-1, 0, 1, 2, 3].map((i) => ({ id: String(i), label: keyLabel(i) })),
    answer: String(index),
    explain: `${keyLabel(index)} — «${name}». ${desc.length > 220 ? desc.slice(0, 220) + "…" : desc}`,
  };
}

function championQuestion(data: GameData, rng: Rng): Question {
  const champ = pick(data.championList, rng);
  return {
    prompt: "Что это за чемпион?",
    visual: { kind: "splash", champ, x: 25 + rng() * 50, y: 15 + rng() * 40 },
    options: champOptions([champ, ...similarChampions(data, champ, 3, rng)], rng),
    answer: champ.id,
    explain: `Это ${champ.name}, ${champ.title}.`,
  };
}

function priceQuestion(data: GameData, rng: Rng): Question {
  const pool = Object.values(data.items).filter((i) => {
    const t = itemTier(i);
    return (t === "legendary" || t === "boots" || t === "epic") && i.gold.total > 0;
  });
  const item = pick(pool, rng);
  const price = item.gold.total;
  const prices = new Set<number>([price]);
  // Prices of other items of the same tier look realistic; fall back to nearby round numbers.
  for (const other of shuffle(pool, rng)) {
    if (prices.size >= 4) break;
    const p = other.gold.total;
    if (itemTier(other) === itemTier(item) && [...prices].every((x) => Math.abs(x - p) >= 100)) prices.add(p);
  }
  for (const d of shuffle([-500, -300, -200, 200, 300, 500], rng)) {
    if (prices.size >= 4) break;
    if (price + d > 0) prices.add(price + d);
  }
  const parts = (item.from ?? []).map((id) => data.items[id]?.name).filter(Boolean);
  return {
    prompt: `Сколько стоит «${item.name}»?`,
    visual: { kind: "item", id: item.id },
    options: shuffle(
      [...prices].map((p) => ({ id: String(p), label: `${p} зол.` })),
      rng,
    ),
    answer: String(price),
    explain: `«${item.name}» стоит ${price} золота.${parts.length ? ` Собирается из: ${parts.join(", ")}.` : ""}`,
  };
}

const STRONG_HEALERS = ["Soraka", "Aatrox", "Vladimir", "DrMundo", "Warwick", "Sylas", "Yuumi"];
const COUNTER_CHAMPS = ["Garen", "Darius", "MasterYi", "Annie", "Lux", "Malzahar", "MissFortune", "Ashe", "Caitlyn"];
type Kind = keyof typeof COUNTERS;

function counterQuestion(data: GameData, rng: Rng): Question {
  const all = data.championList;
  for (let attempt = 0; attempt < 40; attempt++) {
    const me = data.champions[pick(COUNTER_CHAMPS, rng)];
    if (!me) continue;
    const fam = family(archetypeFor(me));
    const kinds = (["antiheal", "armor", "mr", "pen", "antiburst"] as Kind[]).filter((k) => COUNTERS[k][fam].some((i) => i in data.items));
    const kind = pick(kinds, rng);
    const others = (c: Champion) => c.id !== me.id;
    let core: Champion[];
    switch (kind) {
      case "antiheal":
        core = sample(STRONG_HEALERS.map((id) => data.champions[id]).filter(Boolean), 2, rng, others);
        break;
      case "armor":
        core = sample(all, 4, rng, (c) => others(c) && damageType(c) === "ad");
        break;
      case "mr":
        core = sample(all, 4, rng, (c) => others(c) && damageType(c) === "ap");
        break;
      case "pen":
        core = sample(all, 3, rng, (c) => others(c) && ["tank", "support_tank"].includes(baseArchetype(c)));
        break;
      default:
        core = sample(all, 3, rng, (c) => others(c) && ["assassin_ad", "assassin_ap"].includes(baseArchetype(c)));
    }
    const filler = sample(all, 5 - core.length, rng, (c) => others(c) && !HEALERS.has(c.id), core);
    const enemies = shuffle([...core, ...filler], rng);
    const needs = enemyNeeds(analyzeEnemies(enemies));
    const need = needs.find((n) => n.kind === kind);
    if (!need) continue;

    const answer = COUNTERS[kind][fam].find((i) => i in data.items)!;
    // Any counter item of this family could be argued for, so none of them may be a wrong option.
    const counterIds = new Set(Object.values(COUNTERS).flatMap((byFam) => byFam[fam]));
    // Defensive items could also be a fair answer, so they never appear as wrong options.
    const defensive = (id: string) => ["Armor", "SpellBlock", "MagicResist", "Tenacity"].some((t) => data.items[id]?.tags.includes(t));
    const fine = (id: string) => !counterIds.has(id) && !defensive(id);
    const base = buildFor(data, me);
    const defaults = [...base.core, ...base.late].map((p) => p.id);
    const legendary = Object.values(data.items)
      .filter((i) => itemTier(i) === "legendary")
      .map((i) => i.id);
    const wrong = [
      ...sample(defaults, 3, rng, fine),
      ...sample(legendary, 3, rng, fine),
    ].filter((id, i, a) => a.indexOf(id) === i);
    if (wrong.length < 3) continue;

    return {
      prompt: `Ты играешь за ${me.name}. Какой предмет купить против этих врагов?`,
      visual: { kind: "team", me, enemies },
      options: shuffle(
        [answer, ...wrong.slice(0, 3)].map((id) => ({ id, label: data.items[id].name, item: id })),
        rng,
      ),
      answer,
      explain: COUNTER_REASON[kind](need.champs),
    };
  }
  // Extremely unlikely: fall back to another quiz type rather than failing.
  return priceQuestion(data, rng);
}

export function makeQuestion(id: QuizId, data: GameData, rng: Rng = Math.random): Question {
  switch (id) {
    case "ability":
      return abilityQuestion(data, rng);
    case "key":
      return keyQuestion(data, rng);
    case "champion":
      return championQuestion(data, rng);
    case "price":
      return priceQuestion(data, rng);
    case "counter":
      return counterQuestion(data, rng);
  }
}
