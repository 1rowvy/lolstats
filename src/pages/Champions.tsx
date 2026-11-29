import { useMemo, useState } from "react";
import { useGameData } from "../lib/data";
import { CLASS_NAMES, DIFFICULTY_NAMES, difficultyLevel } from "../lib/ddragon";
import { useNav } from "../lib/nav";
import { ChampionIcon } from "../components/Icons";
import { championRoles, ROLES, ROLE_SHORT, type Role } from "../data/roles";
import { hasHandGuide } from "../data/champions";

const CLASSES = Object.keys(CLASS_NAMES);

export default function Champions() {
  const { championList } = useGameData();
  const nav = useNav();
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<Role | null>(null);
  const [cls, setCls] = useState<string | null>(null);
  const [diff, setDiff] = useState<1 | 2 | 3 | null>(null);
  const [onlyGuides, setOnlyGuides] = useState(false);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return championList.filter((c) => {
      if (q && !c.name.toLowerCase().includes(q) && !c.id.toLowerCase().includes(q)) return false;
      if (role && !championRoles(c.id, c.tags).includes(role)) return false;
      if (cls && !c.tags.includes(cls)) return false;
      if (diff && difficultyLevel(c) !== diff) return false;
      if (onlyGuides && !hasHandGuide(c.id)) return false;
      return true;
    });
  }, [championList, query, role, cls, diff, onlyGuides]);

  return (
    <div className="page">
      <header className="page-head">
        <h1>Чемпионы</h1>
        <p className="muted">Выбери чемпиона, чтобы открыть гайд: как играть и что собирать.</p>
      </header>

      <div className="filters">
        <input
          className="search"
          type="search"
          placeholder="Поиск по имени…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
        <div className="chips">
          <span className="chips-label">Роль</span>
          {ROLES.map((r) => (
            <button key={r} className={`chip ${role === r ? "on" : ""}`} onClick={() => setRole(role === r ? null : r)}>
              {ROLE_SHORT[r]}
            </button>
          ))}
        </div>
        <div className="chips">
          <span className="chips-label">Класс</span>
          {CLASSES.map((c) => (
            <button key={c} className={`chip ${cls === c ? "on" : ""}`} onClick={() => setCls(cls === c ? null : c)}>
              {CLASS_NAMES[c]}
            </button>
          ))}
        </div>
        <div className="chips">
          <span className="chips-label">Сложность</span>
          {([1, 2, 3] as const).map((d) => (
            <button key={d} className={`chip ${diff === d ? "on" : ""}`} onClick={() => setDiff(diff === d ? null : d)}>
              {DIFFICULTY_NAMES[d]}
            </button>
          ))}
          <label className="check">
            <input type="checkbox" checked={onlyGuides} onChange={(e) => setOnlyGuides(e.target.checked)} />
            только с ручным гайдом
          </label>
        </div>
      </div>

      <p className="muted small">Найдено: {list.length}</p>

      <div className="champ-grid">
        {list.map((c) => (
          <button key={c.id} className="champ-card" onClick={() => nav.openChampion(c.id)} title={`${c.name}, ${c.title}`}>
            <div className="champ-card-img">
              <ChampionIcon champ={c} size={72} />
              {hasHandGuide(c.id) && (
                <span className="badge-guide" title="Есть подробный ручной гайд">
                  ★
                </span>
              )}
            </div>
            <span className="champ-card-name">{c.name}</span>
            <span className="champ-card-meta">
              {championRoles(c.id, c.tags)
                .slice(0, 2)
                .map((r) => ROLE_SHORT[r])
                .join(" · ")}
            </span>
          </button>
        ))}
      </div>
      {list.length === 0 && <p className="empty">Никого не нашлось. Попробуй убрать фильтры.</p>}
    </div>
  );
}
