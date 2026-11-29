// Champion guide page. Stage 1–2 version: Data Dragon info plus the build engine output.
// Stage 3 adds hand-written guides, game plan tabs and matchups on top of this.

import { useMemo, useState } from "react";
import { useGameData } from "../lib/data";
import {
  CLASS_NAMES,
  DIFFICULTY_NAMES,
  championSplash,
  cleanDescription,
  difficultyLevel,
  passiveIcon,
  spellIcon,
} from "../lib/ddragon";
import { useNav } from "../lib/nav";
import { ARCHETYPE_HINTS, ARCHETYPE_NAMES, archetypeFor } from "../lib/archetype";
import { buildFor, runesFor, skillOrderFor } from "../lib/builds";
import { championRoles, ROLES, ROLE_NAMES, ROLE_SHORT, type Role } from "../data/roles";
import { hasHandGuide } from "../data/champions";
import { ChampionIcon } from "../components/Icons";
import { BuildBlock } from "../components/BuildBlock";
import { RunesBlock } from "../components/RunesBlock";
import { SkillOrderTable } from "../components/SkillOrder";
import { EnemyPicker } from "../components/EnemyPicker";

type Section = "build" | "skills" | "tips";

export default function ChampionGuide() {
  const data = useGameData();
  const nav = useNav();
  const champ = nav.championId ? data.champions[nav.championId] : undefined;
  const mainRoles = champ ? championRoles(champ.id, champ.tags) : [];
  const [roleState, setRole] = useState<{ champ: string; role: Role } | null>(null);
  const role = roleState && roleState.champ === champ?.id ? roleState.role : mainRoles[0];
  const [enemies, setEnemies] = useState<string[]>([]);
  const [section, setSection] = useState<Section>("build");

  const result = useMemo(() => {
    if (!champ || !role) return null;
    const archetype = archetypeFor(champ, role);
    return {
      archetype,
      build: buildFor(data, champ, role, enemies.map((id) => data.champions[id])),
      runes: runesFor(data, champ, role),
      skills: skillOrderFor(champ, archetype),
    };
  }, [champ, role, enemies, data]);

  if (!champ || !role || !result) {
    return (
      <div className="page">
        <p className="empty">Чемпион не выбран.</p>
        <button onClick={() => nav.go("champions")}>К списку чемпионов</button>
      </div>
    );
  }

  const otherRoles = ROLES.filter((r) => !mainRoles.includes(r));

  return (
    <div className="page guide">
      <div className="guide-hero" style={{ backgroundImage: `url(${championSplash(champ)})` }}>
        <div className="guide-hero-shade" />
        <div className="guide-hero-content">
          <button className="link back" onClick={() => nav.go("champions")}>
            ← все чемпионы
          </button>
          <div className="guide-title">
            <ChampionIcon champ={champ} size={84} />
            <div>
              <h1>{champ.name}</h1>
              <p className="subtitle">{champ.title}</p>
              <div className="tags">
                {champ.tags.map((t) => (
                  <span key={t} className="tag">
                    {CLASS_NAMES[t] ?? t}
                  </span>
                ))}
                <span className={`tag diff-${difficultyLevel(champ)}`}>Сложность: {DIFFICULTY_NAMES[difficultyLevel(champ)]}</span>
                <span className="tag">{ARCHETYPE_NAMES[result.archetype]}</span>
                {hasHandGuide(champ.id) ? (
                  <span className="tag tag-hand">Ручной гайд</span>
                ) : (
                  <span className="tag tag-auto" title="Собран автоматически из данных Riot и правил приложения">
                    Автоматический гайд
                  </span>
                )}
              </div>
            </div>
          </div>
          <p className="guide-summary">{ARCHETYPE_HINTS[result.archetype]}</p>
        </div>
      </div>

      <div className="role-bar">
        <span className="chips-label">Роль</span>
        {mainRoles.map((r) => (
          <button key={r} className={`chip ${role === r ? "on" : ""}`} onClick={() => setRole({ champ: champ.id, role: r })} title={ROLE_NAMES[r]}>
            {ROLE_SHORT[r]}
          </button>
        ))}
        {otherRoles.length > 0 && (
          <select
            className="chip-select"
            value={otherRoles.includes(role) ? role : ""}
            onChange={(e) => e.target.value && setRole({ champ: champ.id, role: e.target.value as Role })}
            title="Нестандартная роль"
          >
            <option value="">другая роль…</option>
            {otherRoles.map((r) => (
              <option key={r} value={r}>
                {ROLE_SHORT[r]}
              </option>
            ))}
          </select>
        )}
      </div>

      <nav className="tabs">
        <button className={section === "build" ? "on" : ""} onClick={() => setSection("build")}>
          Сборка и руны
        </button>
        <button className={section === "skills" ? "on" : ""} onClick={() => setSection("skills")}>
          Умения
        </button>
        <button className={section === "tips" ? "on" : ""} onClick={() => setSection("tips")}>
          Советы
        </button>
      </nav>

      {section === "build" && (
        <div className="guide-cols">
          <div className="card">
            <h3>Сборка</h3>
            <p className="muted small">Укажи вражеских чемпионов, и сборка подстроится: защита, антихил, пробивание.</p>
            <EnemyPicker value={enemies} onChange={setEnemies} exclude={champ.id} />
            <BuildBlock build={result.build} />
          </div>
          <div className="card">
            <h3>Руны</h3>
            <RunesBlock page={result.runes} />
          </div>
        </div>
      )}

      {section === "skills" && (
        <div className="card">
          <h3>Порядок умений</h3>
          <SkillOrderTable champ={champ} order={result.skills} />
          <h3>Умения</h3>
          <ul className="spells">
            <li>
              <img src={passiveIcon(data.version, champ)} alt="" width={48} height={48} />
              <div>
                <div className="pick-name">
                  <kbd>П</kbd> {champ.passive.name} <span className="muted small">пассивное умение</span>
                </div>
                <p dangerouslySetInnerHTML={{ __html: cleanDescription(champ.passive.description) }} />
              </div>
            </li>
            {champ.spells.map((s, i) => (
              <li key={s.id}>
                <img src={spellIcon(data.version, s)} alt="" width={48} height={48} />
                <div>
                  <div className="pick-name">
                    <kbd>{"QWER"[i]}</kbd> {s.name}
                    <span className="muted small">
                      {" "}
                      перезарядка {s.cooldownBurn} с{s.costBurn && s.costBurn !== "0" ? `, стоимость ${s.costBurn}` : ""}
                    </span>
                  </div>
                  <p dangerouslySetInnerHTML={{ __html: cleanDescription(s.description) }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {section === "tips" && (
        <div className="guide-cols">
          <div className="card">
            <h3>Как играть за {champ.name}</h3>
            <ul className="tips">
              {champ.allytips.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            {champ.allytips.length === 0 && <p className="muted">Советов пока нет.</p>}
          </div>
          <div className="card">
            <h3>Как играть против</h3>
            <ul className="tips">
              {champ.enemytips.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            {champ.enemytips.length === 0 && <p className="muted">Советов пока нет.</p>}
          </div>
          <div className="card wide">
            <h3>История</h3>
            <p className="muted">{champ.blurb}</p>
          </div>
        </div>
      )}
    </div>
  );
}
