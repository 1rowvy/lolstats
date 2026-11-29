declare const process: { argv: string[]; exit(code: number): never };

// Validates hand-written champion guides against the current Data Dragon patch.
// Run with `npm run check:guides`. Exits with code 1 when there are errors.
//
// Checks: champion ids, item ids (purchasable on Summoner's Rift), rune ids and their tree/row,
// stat shards, summoner spells, skill order rules, combo keys, matchup champions, and that every
// build/rune/spell/skill/combo entry has a reason. Warns when a guide is several patches behind.

import { HAND_GUIDES } from "../src/data/champions/index.ts";
import type { ChampionGuide, Reasoned, SpellKey } from "../src/data/champions/types.ts";
import { ROLES } from "../src/data/roles.ts";
import { itemTier, riftItems, type Item, type RuneTree } from "../src/lib/ddragon.ts";
import { SHARD_ROWS } from "../src/lib/builds.ts";
import { patchDistance, STALE_PATCHES } from "../src/lib/guides.ts";

const DD = "https://ddragon.leagueoflegends.com";

async function json<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return (await res.json()) as T;
}

const version = process.argv[2] ?? (await json<string[]>(`${DD}/api/versions.json`))[0];
const base = `${DD}/cdn/${version}/data/en_US`;
const [champData, itemData, summData, runeTrees] = await Promise.all([
  json<{ data: Record<string, { spells: unknown[] }> }>(`${base}/championFull.json`),
  json<{ data: Record<string, Omit<Item, "id">> }>(`${base}/item.json`),
  json<{ data: Record<string, { key: string; name: string; modes: string[] }> }>(`${base}/summoner.json`),
  json<RuneTree[]>(`${base}/runesReforged.json`),
]);

const champions = champData.data;
const items = riftItems(itemData.data);
const summoners = new Map(Object.values(summData.data).filter((s) => s.modes.includes("CLASSIC")).map((s) => [s.key, s.name]));
const runes = new Map<number, { tree: number; row: number; name: string }>();
for (const t of runeTrees) t.slots.forEach((s, row) => s.runes.forEach((r) => runes.set(r.id, { tree: t.id, row, name: r.name })));
const trees = new Set(runeTrees.map((t) => t.id));

let errors = 0;
let warnings = 0;

function check(guideId: string) {
  const g: ChampionGuide = HAND_GUIDES[guideId];
  const err = (where: string, msg: string) => {
    errors++;
    console.log(`  ✗ ${where}: ${msg}`);
  };
  const warn = (where: string, msg: string) => {
    warnings++;
    console.log(`  ! ${where}: ${msg}`);
  };
  const reasoned = <T>(where: string, r: Reasoned<T> | undefined) => {
    if (r && !r.reason?.trim()) err(where, `no reason for ${String(r.id)}`);
  };
  const texts = (where: string, list: string[] | undefined) => {
    if (list && (list.length === 0 || list.some((t) => !t.trim()))) err(where, "empty text");
  };

  console.log(`${guideId} (patch ${g.patch})`);
  if (!champions[guideId]) err("id", `no champion "${guideId}" in Data Dragon (use the Data Dragon id, not the name)`);
  if (!/^\d+\.\d+$/.test(g.patch)) err("patch", `expected "major.minor", got "${g.patch}"`);
  const behind = patchDistance(g.patch, version);
  if (behind >= STALE_PATCHES) warn("patch", `${behind} patches behind ${version}, review the guide`);

  g.roles?.forEach((r) => ROLES.includes(r) || err("roles", `unknown role ${r}`));
  if (g.summary !== undefined && !g.summary.trim()) err("summary", "empty");
  texts("strengths", g.strengths);
  texts("weaknesses", g.weaknesses);
  texts("powerSpikes", g.powerSpikes);
  texts("mistakes", g.mistakes);

  const spellCount = champions[guideId]?.spells.length ?? 4;
  g.combos?.forEach((c, i) => {
    const where = `combos[${i}] ${c.name}`;
    if (!c.when?.trim() || !c.reason?.trim()) err(where, "needs `when` and `reason`");
    if (c.keys.length === 0) err(where, "no keys");
    for (const k of c.keys) {
      if (k === "AA" || /^[QWER]2?$/.test(k)) continue;
      const m = /^S(\d+)$/.exec(k);
      if (m && summoners.has(m[1])) continue;
      err(where, `unknown key ${k}`);
    }
    if (spellCount !== 4) err(where, "champion does not have 4 spells");
  });

  g.matchups?.forEach((m, i) => {
    if (!champions[m.champion]) err(`matchups[${i}]`, `no champion "${m.champion}"`);
    if (m.champion === guideId) err(`matchups[${i}]`, "matchup against itself");
    if (!m.tip?.trim()) err(`matchups[${i}]`, "empty tip");
  });

  for (const [role, rg] of Object.entries(g.byRole ?? {})) {
    if (!ROLES.includes(role as never)) err(`byRole.${role}`, "unknown role");
    const at = (s: string) => `${role}.${s}`;

    const b = rg.build;
    if (b) {
      const all: [string, Reasoned<string>][] = [
        ...(b.start ?? []).map((r) => ["start", r] as [string, Reasoned<string>]),
        ...(b.boots ? [["boots", b.boots] as [string, Reasoned<string>]] : []),
        ...(b.core ?? []).map((r) => ["core", r] as [string, Reasoned<string>]),
        ...(b.full ?? []).map((r) => ["full", r] as [string, Reasoned<string>]),
        ...(b.situational ?? []).map((r) => ["situational", r] as [string, Reasoned<string>]),
      ];
      for (const [slot, r] of all) {
        reasoned(at(slot), r);
        const item = items[r.id];
        if (!item) {
          err(at(slot), `item ${r.id} is not purchasable on Summoner's Rift in ${version}`);
          continue;
        }
        if (slot === "boots" && !item.tags.includes("Boots")) err(at(slot), `${r.id} ${item.name} is not boots`);
        if ((slot === "core" || slot === "full") && itemTier(item) !== "legendary")
          warn(at(slot), `${r.id} ${item.name} is not a legendary item`);
      }
      const ids = [...(b.core ?? []), ...(b.full ?? [])].map((r) => r.id);
      if (new Set(ids).size !== ids.length) err(at("build"), "the same item twice in core/full");
    }

    const ru = rg.runes;
    if (ru) {
      if (!trees.has(ru.primaryTree)) err(at("runes"), `unknown primary tree ${ru.primaryTree}`);
      if (!trees.has(ru.secondaryTree)) err(at("runes"), `unknown secondary tree ${ru.secondaryTree}`);
      if (ru.primaryTree === ru.secondaryTree) err(at("runes"), "secondary tree equals primary tree");
      const ks = runes.get(ru.keystone.id);
      reasoned(at("keystone"), ru.keystone);
      if (!ks || ks.tree !== ru.primaryTree || ks.row !== 0) err(at("keystone"), `${ru.keystone.id} is not a keystone of ${ru.primaryTree}`);
      if (ru.primary.length !== 3) err(at("runes.primary"), "expected 3 runes");
      ru.primary.forEach((p, i) => {
        reasoned(at(`primary[${i}]`), p);
        const r = runes.get(p.id);
        if (!r || r.tree !== ru.primaryTree || r.row !== i + 1) err(at(`primary[${i}]`), `${p.id} is not in row ${i + 1} of ${ru.primaryTree}`);
      });
      if (ru.secondary.length !== 2) err(at("runes.secondary"), "expected 2 runes");
      const rows = ru.secondary.map((p, i) => {
        reasoned(at(`secondary[${i}]`), p);
        const r = runes.get(p.id);
        if (!r || r.tree !== ru.secondaryTree || r.row === 0) err(at(`secondary[${i}]`), `${p.id} is not a minor rune of ${ru.secondaryTree}`);
        return r?.row;
      });
      if (rows[0] !== undefined && rows[0] === rows[1]) err(at("runes.secondary"), "both runes from the same row");
      if (ru.shards) {
        if (ru.shards.length !== 3) err(at("shards"), "expected 3 shards");
        ru.shards.forEach((s, i) => {
          reasoned(at(`shards[${i}]`), s);
          if (!SHARD_ROWS[i]?.includes(s.id)) err(at(`shards[${i}]`), `${s.id} is not allowed in shard row ${i + 1}`);
        });
      }
    }

    if (rg.summoners) {
      if (rg.summoners.length !== 2) err(at("summoners"), "expected 2 summoner spells");
      if (rg.summoners[0]?.id === rg.summoners[1]?.id) err(at("summoners"), "the same spell twice");
      rg.summoners.forEach((s) => {
        reasoned(at("summoners"), s);
        if (!summoners.has(s.id)) err(at("summoners"), `summoner spell ${s.id} does not exist in Classic mode`);
      });
      if (role === "jungle" && !rg.summoners.some((s) => s.id === "11")) err(at("summoners"), "jungle needs Smite (11)");
    }

    const so = rg.skillOrder;
    if (so) {
      if (!so.reason.trim()) err(at("skillOrder"), "no reason");
      if (so.levels.length !== 18) err(at("skillOrder"), `expected 18 levels, got ${so.levels.length}`);
      const ranks: Record<SpellKey, number> = { Q: 0, W: 0, E: 0, R: 0 };
      so.levels.forEach((k, i) => {
        const lvl = i + 1;
        ranks[k] += 1;
        if (k === "R") {
          const allowed = lvl >= 16 ? 3 : lvl >= 11 ? 2 : lvl >= 6 ? 1 : 0;
          if (ranks.R > allowed) err(at("skillOrder"), `R rank ${ranks.R} at level ${lvl}`);
        } else {
          if (ranks[k] > 5) err(at("skillOrder"), `${k} above rank 5 at level ${lvl}`);
          if (2 * ranks[k] - 1 > lvl) err(at("skillOrder"), `${k} rank ${ranks[k]} needs level ${2 * ranks[k] - 1}, got ${lvl}`);
        }
      });
    }
  }
}

const ids = Object.keys(HAND_GUIDES).sort();
console.log(`Checking ${ids.length} guides against patch ${version}\n`);
for (const id of ids) check(id);
console.log(`\n${errors} errors, ${warnings} warnings`);
process.exit(errors ? 1 : 0);
