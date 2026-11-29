// Data Dragon types, image URLs and cleanup helpers.

export const CDN = "https://ddragon.leagueoflegends.com/cdn";

export interface DdImage {
  full: string;
}

export interface ChampionSpell {
  id: string;
  name: string;
  description: string;
  tooltip: string;
  maxrank: number;
  cooldownBurn: string;
  costBurn: string;
  rangeBurn: string;
  image: DdImage;
}

export interface ChampionInfo {
  attack: number;
  defense: number;
  magic: number;
  difficulty: number;
}

export interface Champion {
  id: string;
  /** numeric id as a string, e.g. "1" for Annie */
  key: string;
  name: string;
  title: string;
  blurb: string;
  lore: string;
  tags: string[];
  partype: string;
  info: ChampionInfo;
  stats: Record<string, number>;
  allytips: string[];
  enemytips: string[];
  spells: ChampionSpell[];
  passive: { name: string; description: string; image: DdImage };
  image: DdImage;
}

export interface Item {
  id: string;
  name: string;
  description: string;
  plaintext: string;
  from?: string[];
  into?: string[];
  gold: { base: number; total: number; sell: number; purchasable: boolean };
  tags: string[];
  maps: Record<string, boolean>;
  stats: Record<string, number>;
  depth?: number;
  consumed?: boolean;
  inStore?: boolean;
  hideFromAll?: boolean;
  requiredChampion?: string;
  requiredAlly?: string;
  image: DdImage;
}

export interface SummonerSpell {
  id: string;
  /** numeric id as a string; this is what we reference */
  key: string;
  name: string;
  description: string;
  cooldownBurn: string;
  summonerLevel: number;
  modes: string[];
  image: DdImage;
}

export interface Rune {
  id: number;
  key: string;
  icon: string;
  name: string;
  shortDesc: string;
  longDesc: string;
}

export interface RuneTree {
  id: number;
  key: string;
  icon: string;
  name: string;
  slots: { runes: Rune[] }[];
}

export const championIcon = (v: string, c: Champion) => `${CDN}/${v}/img/champion/${c.image.full}`;
export const championSplash = (c: Champion, skin = 0) => `${CDN}/img/champion/splash/${c.id}_${skin}.jpg`;
export const championLoading = (c: Champion, skin = 0) => `${CDN}/img/champion/loading/${c.id}_${skin}.jpg`;
export const spellIcon = (v: string, s: ChampionSpell) => `${CDN}/${v}/img/spell/${s.image.full}`;
export const passiveIcon = (v: string, c: Champion) => `${CDN}/${v}/img/passive/${c.passive.image.full}`;
export const itemIcon = (v: string, id: string) => `${CDN}/${v}/img/item/${id}.png`;
export const summonerIcon = (v: string, s: SummonerSpell) => `${CDN}/${v}/img/spell/${s.image.full}`;
export const runeIcon = (path: string) => `${CDN}/img/${path}`;

/** Summoner's Rift map id in Data Dragon. */
export const SUMMONERS_RIFT = "11";

/** Mode-specific items that Data Dragon still flags for map 11 (ARAM Guardian's items, event drinks). */
const NOT_ON_RIFT = new Set(["2051", "3112", "3177", "3184", "2141"]);

/**
 * Items that can be bought on Summoner's Rift.
 * Data Dragon marks some mode-specific copies (Arena, ARAM variants with 6-digit ids) as available on map 11,
 * so we also drop ids above 9999 and then deduplicate by name, keeping the lowest id.
 */
export function riftItems(all: Record<string, Omit<Item, "id">>): Record<string, Item> {
  const byName = new Map<string, Item>();
  const buyable = (id: string) => !!all[id]?.gold?.purchasable;
  for (const [id, raw] of Object.entries(all)) {
    if (Number(id) > 9999 || NOT_ON_RIFT.has(id)) continue;
    // Quest rewards (support item upgrades) are built from an item you cannot buy.
    if (raw.from?.some((p) => !buyable(p))) continue;
    if (!raw.maps?.[SUMMONERS_RIFT]) continue;
    if (!raw.gold?.purchasable) continue;
    if (raw.hideFromAll || raw.inStore === false) continue;
    if (raw.requiredChampion || raw.requiredAlly) continue;
    const item: Item = { ...raw, id };
    const prev = byName.get(item.name);
    if (!prev || Number(id) < Number(prev.id)) byName.set(item.name, item);
  }
  const out: Record<string, Item> = {};
  for (const item of byName.values()) out[item.id] = item;
  // Recipes may point at dropped duplicates; keep only links that resolve.
  for (const item of Object.values(out)) {
    if (item.from) item.from = item.from.filter((id) => id in out);
    if (item.into) item.into = item.into.filter((id) => id in out);
  }
  return out;
}

export type ItemTier = "starter" | "consumable" | "trinket" | "boots" | "basic" | "epic" | "legendary";

export function itemTier(item: Item): ItemTier {
  const t = item.tags;
  if (t.includes("Trinket")) return "trinket";
  if (item.consumed || t.includes("Consumable")) return "consumable";
  if (t.includes("Boots")) return "boots";
  const final = !item.into || item.into.length === 0;
  const hasRecipe = !!item.from && item.from.length > 0;
  if (final && (t.includes("Lane") || t.includes("Jungle") || t.includes("GoldPer")) && item.gold.total <= 1000) return "starter";
  if (final && item.gold.total >= 2000) return "legendary";
  if (!hasRecipe && !final) return "basic";
  if (hasRecipe && !final) return "epic";
  return item.gold.total >= 2000 ? "legendary" : "epic";
}

const ALLOWED_TAGS = new Set([
  "br", "stats", "attention", "passive", "active", "rarityMythic", "rarityLegendary", "rarityGeneric",
  "magicDamage", "physicalDamage", "trueDamage", "healing", "shield", "status", "keywordMajor", "keywordStealth",
  "speed", "scaleAD", "scaleAP", "scaleHealth", "scaleArmor", "scaleMR", "scaleMana", "scaleLevel",
  "lifeSteal", "onHit", "unique", "rules", "flavorText", "mainText", "li", "buffedStat", "nerfedStat", "OnHit",
]);

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * Turn a Data Dragon description into safe HTML.
 * Known tags become `<span class="dd-<tag>">`, `<br>` stays, everything else (and every attribute) is dropped.
 */
export function cleanDescription(html: string): string {
  const out: string[] = [];
  const re = /<\s*(\/?)\s*([a-zA-Z][\w-]*)[^>]*?(\/?)\s*>/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    out.push(escapeHtml(html.slice(last, m.index)));
    last = re.lastIndex;
    const [, closing, tag] = m;
    if (tag.toLowerCase() === "br") {
      out.push("<br>");
    } else if (ALLOWED_TAGS.has(tag)) {
      out.push(closing ? "</span>" : `<span class="dd-${tag}">`);
    }
  }
  out.push(escapeHtml(html.slice(last)));
  // Collapse runs of line breaks left by removed blocks.
  return out.join("").replace(/(<br>\s*){3,}/g, "<br><br>").replace(/^(<br>\s*)+|(<br>\s*)+$/g, "");
}

/** Plain text without any markup, for search and short labels. */
export function stripHtml(html: string): string {
  return html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

/** Tooltips use `{{ placeholders }}` that only the game client fills in. */
export function stripPlaceholders(s: string): string {
  return s.replace(/\{\{[^}]*\}\}/g, "…");
}

export const CLASS_NAMES: Record<string, string> = {
  Assassin: "Убийца",
  Fighter: "Боец",
  Mage: "Маг",
  Marksman: "Стрелок",
  Support: "Поддержка",
  Tank: "Танк",
};

/** Data Dragon `info.difficulty` is 1..10. */
export function difficultyLevel(c: Champion): 1 | 2 | 3 {
  const d = c.info.difficulty;
  return d <= 3 ? 1 : d <= 6 ? 2 : 3;
}

export const DIFFICULTY_NAMES = { 1: "Лёгкий", 2: "Средний", 3: "Сложный" } as const;
