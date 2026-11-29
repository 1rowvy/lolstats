import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { ddragonFile, ddragonVersion, type DdragonFile } from "./api";
import { riftItems, type Champion, type Item, type Rune, type RuneTree, type SummonerSpell } from "./ddragon";

export interface GameData {
  version: string;
  offline: boolean;
  champions: Record<string, Champion>;
  /** sorted by Russian name */
  championList: Champion[];
  /** Summoner's Rift purchasable items, deduplicated */
  items: Record<string, Item>;
  /** Summoner spells available in Classic mode, keyed by numeric key */
  summoners: Record<string, SummonerSpell>;
  runeTrees: RuneTree[];
  runes: Record<number, Rune & { treeId: number; slot: number }>;
}

const DataContext = createContext<GameData | null>(null);

export function useGameData(): GameData {
  const data = useContext(DataContext);
  if (!data) throw new Error("useGameData outside DataProvider");
  return data;
}

const STEPS: { file: DdragonFile; label: string }[] = [
  { file: "championFull", label: "чемпионы" },
  { file: "item", label: "предметы" },
  { file: "summoner", label: "заклинания призывателя" },
  { file: "runesReforged", label: "руны" },
];

async function loadGameData(onStep: (label: string) => void): Promise<GameData> {
  onStep("версия патча");
  const { version, offline } = await ddragonVersion();

  let done = 0;
  const texts = await Promise.all(
    STEPS.map(async (s) => {
      const t = await ddragonFile(version, s.file);
      done += 1;
      onStep(`${s.label} (${done}/${STEPS.length})`);
      return t;
    }),
  );
  const [champText, itemText, summText, runeText] = texts;

  const champions: Record<string, Champion> = JSON.parse(champText).data;
  const championList = Object.values(champions).sort((a, b) => a.name.localeCompare(b.name, "ru"));

  const items = riftItems(JSON.parse(itemText).data);

  const summoners: Record<string, SummonerSpell> = {};
  for (const s of Object.values(JSON.parse(summText).data as Record<string, SummonerSpell>)) {
    if (s.modes.includes("CLASSIC")) summoners[s.key] = s;
  }

  const runeTrees: RuneTree[] = JSON.parse(runeText);
  const runes: GameData["runes"] = {};
  for (const tree of runeTrees) {
    tree.slots.forEach((slot, i) => {
      for (const r of slot.runes) runes[r.id] = { ...r, treeId: tree.id, slot: i };
    });
  }

  return { version, offline, champions, championList, items, summoners, runeTrees, runes };
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<GameData | null>(null);
  const [step, setStep] = useState("…");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    loadGameData(setStep)
      .then(setData)
      .catch((e) => setError(String(e)));
  }, []);

  useEffect(load, [load]);

  if (data) return <DataContext.Provider value={data}>{children}</DataContext.Provider>;

  return (
    <div className="splash">
      <div className="splash-logo">lolstats</div>
      {error ? (
        <>
          <p className="splash-error">Не удалось загрузить данные игры.</p>
          <p className="muted small">{error}</p>
          <p className="muted small">
            При первом запуске нужен интернет: данные о чемпионах и предметах скачиваются с серверов Riot (Data
            Dragon). Потом приложение работает и без сети.
          </p>
          <button onClick={load}>Попробовать снова</button>
        </>
      ) : (
        <>
          <div className="spinner" />
          <p className="muted">Загружаю: {step}</p>
        </>
      )}
    </div>
  );
}
