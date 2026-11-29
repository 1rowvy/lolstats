import { useMemo, useState } from "react";
import { useGameData } from "../lib/data";
import { ChampionIcon } from "./Icons";

/** Pick up to five enemy champions by hand to see how the build adapts. */
export function EnemyPicker({ value, onChange, exclude }: { value: string[]; onChange: (ids: string[]) => void; exclude?: string }) {
  const { championList, champions } = useGameData();
  const [query, setQuery] = useState("");
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return championList
      .filter((c) => c.id !== exclude && !value.includes(c.id) && (c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [query, championList, value, exclude]);

  const add = (id: string) => {
    if (value.length >= 5) return;
    onChange([...value, id]);
    setQuery("");
  };

  return (
    <div className="enemy-picker">
      <div className="enemy-row">
        {value.map((id) => (
          <button key={id} className="enemy" title="Убрать" onClick={() => onChange(value.filter((v) => v !== id))}>
            <ChampionIcon champ={champions[id]} size={36} />
            <span>{champions[id].name}</span>
            <span className="x">×</span>
          </button>
        ))}
        {value.length < 5 && (
          <div className="enemy-search">
            <input
              type="search"
              placeholder={value.length ? "Ещё враг…" : "Добавь врагов, чтобы сборка подстроилась…"}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && matches[0]) add(matches[0].id);
              }}
            />
            {matches.length > 0 && (
              <ul className="dropdown">
                {matches.map((c) => (
                  <li key={c.id}>
                    <button onClick={() => add(c.id)}>
                      <ChampionIcon champ={c} size={24} /> {c.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {value.length > 0 && (
          <button className="link" onClick={() => onChange([])}>
            очистить
          </button>
        )}
      </div>
    </div>
  );
}
