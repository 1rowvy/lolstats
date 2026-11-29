// Champion guide page: the hand-written guide merged with the auto-guide (see lib/guides.ts).

import { useMemo, useState } from "react";
import { useGameData } from "../lib/data";
import { CLASS_NAMES, DIFFICULTY_NAMES, championSplash, cleanDescription, passiveIcon, spellIcon } from "../lib/ddragon";
import { useNav } from "../lib/nav";
import { ARCHETYPE_NAMES } from "../lib/archetype";
import { guideRoles, resolveGuide, STALE_PATCHES, type GuideField, type ResolvedGuide } from "../lib/guides";
import { useFavorites } from "../lib/storage";
import { ROLES, ROLE_NAMES, ROLE_SHORT, type Role } from "../data/roles";
import { ROLE_TASKS } from "../data/archetypes";
import { ChampionIcon } from "../components/Icons";
import { BuildBlock } from "../components/BuildBlock";
import { RunesBlock } from "../components/RunesBlock";
import { SkillOrderTable } from "../components/SkillOrder";
import { EnemyPicker } from "../components/EnemyPicker";
import { ComboKeys } from "../components/ComboKeys";

type Section = "play" | "build" | "skills" | "matchups";

const SECTIONS: [Section, string][] = [
  ["play", "Как играть"],
  ["build", "Сборка"],
  ["skills", "Умения и руны"],
  ["matchups", "Матчапы"],
];

function AutoMark({ g, field }: { g: ResolvedGuide; field: GuideField }) {
  if (!g.auto.has(field)) return null;
  return (
    <span className="tag tag-auto" title="Этот раздел собран автоматически по типу чемпиона, а не написан вручную">
      авто
    </span>
  );
}

function List({ items, className = "tips" }: { items: string[]; className?: string }) {
  return (
    <ul className={className}>
      {items.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  );
}

const PHASES: [keyof ResolvedGuide["gamePlan"], string][] = [
  ["early", "Уровни 1–5"],
  ["afterSix", "После 6-го уровня"],
  ["mid", "Середина игры"],
  ["late", "Поздняя игра"],
  ["teamfight", "В командном бою"],
];

function PlayTab({ g }: { g: ResolvedGuide }) {
  const champ = g.champion;
  return (
    <div className="guide-cols">
      <div className="col">
        <div className="card">
          <h3>
            План игры <AutoMark g={g} field="gamePlan" />
          </h3>
          <p className="muted small">{ROLE_TASKS[g.role]}</p>
          <dl className="phases">
            {PHASES.map(([k, label]) =>
              g.gamePlan[k] ? (
                <div key={k} className="phase">
                  <dt>{label}</dt>
                  <dd>{g.gamePlan[k]}</dd>
                </div>
              ) : null,
            )}
          </dl>
        </div>
        <div className="card">
          <h3>
            Комбо <AutoMark g={g} field="combos" />
          </h3>
          {g.combos.length === 0 ? (
            <p className="muted">
              Для этого чемпиона комбо пока не расписаны. Прочитай описание умений на вкладке «Умения и руны» и советы
              Riot ниже: обычно сначала используют контроль (оглушение, замедление), потом урон.
            </p>
          ) : (
            <ul className="combos">
              {g.combos.map((c) => (
                <li key={c.name}>
                  <div className="pick-name">{c.name}</div>
                  <ComboKeys champ={champ} keys={c.keys} />
                  <p className="small">
                    <b>Когда:</b> {c.when}
                  </p>
                  <p className="pick-reason">
                    <b>Зачем:</b> {c.reason}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
        {champ.allytips.length > 0 && (
          <div className="card">
            <h3>Советы от Riot</h3>
            <List items={champ.allytips} />
          </div>
        )}
      </div>
      <div className="col">
        <div className="card">
          <h3>
            Сильные стороны <AutoMark g={g} field="strengths" />
          </h3>
          <List items={g.strengths} className="tips plus" />
          <h3>
            Слабые стороны <AutoMark g={g} field="weaknesses" />
          </h3>
          <List items={g.weaknesses} className="tips minus" />
        </div>
        <div className="card">
          <h3>
            Пики силы <AutoMark g={g} field="powerSpikes" />
          </h3>
          <p className="muted small">Моменты, когда чемпион становится заметно сильнее. В это время стоит искать драку.</p>
          <List items={g.powerSpikes} />
        </div>
        <div className="card">
          <h3>
            Частые ошибки новичка <AutoMark g={g} field="mistakes" />
          </h3>
          <List items={g.mistakes} className="tips minus" />
        </div>
      </div>
    </div>
  );
}

function SkillsTab({ g }: { g: ResolvedGuide }) {
  const { version } = useGameData();
  const champ = g.champion;
  return (
    <div className="guide-cols">
      <div className="col">
        <div className="card">
          <h3>
            Порядок умений <AutoMark g={g} field="skills" />
          </h3>
          <SkillOrderTable champ={champ} order={g.skills} />
        </div>
        <div className="card">
          <h3>Умения</h3>
          <ul className="spells">
            <li>
              <img src={passiveIcon(version, champ)} alt="" width={48} height={48} />
              <div>
                <div className="pick-name">
                  <kbd>П</kbd> {champ.passive.name} <span className="muted small">пассивное умение</span>
                </div>
                <p dangerouslySetInnerHTML={{ __html: cleanDescription(champ.passive.description) }} />
              </div>
            </li>
            {champ.spells.map((s, i) => (
              <li key={s.id}>
                <img src={spellIcon(version, s)} alt="" width={48} height={48} />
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
      </div>
      <div className="card">
        <h3>
          Руны <AutoMark g={g} field="runes" />
        </h3>
        <RunesBlock page={g.runes} />
      </div>
    </div>
  );
}

function MatchupsTab({ g }: { g: ResolvedGuide }) {
  const { champions } = useGameData();
  const nav = useNav();
  const champ = g.champion;
  const easy = g.matchups.filter((m) => m.difficulty === "easy");
  const hard = g.matchups.filter((m) => m.difficulty === "hard");
  const group = (title: string, list: typeof easy, cls: string) =>
    list.length > 0 && (
      <div className="card">
        <h3>{title}</h3>
        <ul className="matchups">
          {list.map((m) => (
            <li key={m.champion} className={cls}>
              <button className="icon-link" onClick={() => nav.openChampion(m.champion)} title="Открыть гайд">
                <ChampionIcon champ={champions[m.champion]} size={44} />
              </button>
              <div>
                <div className="pick-name">{champions[m.champion].name}</div>
                <div className="pick-reason">{m.tip}</div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    );
  return (
    <div className="guide-cols">
      <div className="col">
        {g.matchups.length === 0 ? (
          <div className="card">
            <h3>
              Матчапы <AutoMark g={g} field="matchups" />
            </h3>
            <p className="muted">
              Для этого чемпиона матчапы ещё не описаны. Общее правило: против врага с дальней атакой играй осторожно и
              подходи, только когда он потратил умения; против бойцов ближнего боя не дерись долго у их миньонов.
            </p>
          </div>
        ) : (
          <>
            {group("Тяжело играть против", hard, "hard")}
            {group("Легко играть против", easy, "easy")}
          </>
        )}
      </div>
      <div className="card">
        <h3>Как враги играют против {champ.name}</h3>
        <p className="muted small">Советы Riot для соперников. Знай, чего от тебя ждут.</p>
        {champ.enemytips.length ? <List items={champ.enemytips} /> : <p className="muted">Советов нет.</p>}
      </div>
    </div>
  );
}

export default function ChampionGuide() {
  const data = useGameData();
  const nav = useNav();
  const { isFavorite, toggle } = useFavorites();
  const champ = nav.championId ? data.champions[nav.championId] : undefined;
  const mainRoles = champ ? guideRoles(champ) : [];
  const [roleState, setRole] = useState<{ champ: string; role: Role } | null>(null);
  const role = roleState && roleState.champ === champ?.id ? roleState.role : mainRoles[0];
  const [enemies, setEnemies] = useState<string[]>([]);
  // Dev only: `#guide/Garen/build` opens a tab directly (handy for screenshots).
  const [section, setSection] = useState<Section>(
    () => (import.meta.env.DEV && (location.hash.split("/")[2] as Section)) || "play",
  );

  const g = useMemo(
    () => (champ && role ? resolveGuide(data, champ, role, enemies.map((id) => data.champions[id])) : null),
    [champ, role, enemies, data],
  );

  if (!champ || !role || !g) {
    return (
      <div className="page">
        <p className="empty">Чемпион не выбран.</p>
        <button onClick={() => nav.go("champions")}>К списку чемпионов</button>
      </div>
    );
  }

  const otherRoles = ROLES.filter((r) => !mainRoles.includes(r));
  const fav = isFavorite(champ.id);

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
              <h1>
                {champ.name}
                <button
                  className={`fav-btn ${fav ? "on" : ""}`}
                  onClick={() => toggle(champ.id)}
                  title={fav ? "Убрать из избранного" : "В избранное: чемпион появится на главной"}
                >
                  {fav ? "★" : "☆"}
                </button>
              </h1>
              <p className="subtitle">{champ.title}</p>
              <div className="tags">
                {g.roles.map((r) => (
                  <span key={r} className="tag">
                    {ROLE_SHORT[r]}
                  </span>
                ))}
                {champ.tags.map((t) => (
                  <span key={t} className="tag">
                    {CLASS_NAMES[t] ?? t}
                  </span>
                ))}
                <span className={`tag diff-${g.difficulty}`}>Сложность: {DIFFICULTY_NAMES[g.difficulty]}</span>
                <span className="tag">{ARCHETYPE_NAMES[g.archetype]}</span>
                {g.hand ? (
                  <span className="tag tag-hand" title={`Написан для патча ${g.patch}`}>
                    Ручной гайд · патч {g.patch}
                  </span>
                ) : (
                  <span className="tag tag-auto" title="Собран автоматически из данных Riot и правил приложения">
                    Автоматический гайд
                  </span>
                )}
              </div>
            </div>
          </div>
          <p className="guide-summary">{g.summary}</p>
        </div>
      </div>

      {g.hand && g.patchesBehind >= STALE_PATCHES && (
        <div className="warn">
          Гайд написан для патча {g.patch}, а сейчас {data.version}. С тех пор вышло {g.patchesBehind} патчей: предметы и
          умения могли измениться. Сборка всё равно проверяется по текущему патчу, исчезнувшие предметы заменены.
        </div>
      )}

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
        {otherRoles.includes(role) && <span className="muted small">Нестандартная роль: сборка и план собраны автоматически.</span>}
      </div>

      <nav className="tabs">
        {SECTIONS.map(([s, label]) => (
          <button key={s} className={section === s ? "on" : ""} onClick={() => setSection(s)}>
            {label}
          </button>
        ))}
      </nav>

      {section === "play" && <PlayTab g={g} />}

      {section === "build" && (
        <div className="card">
          <h3>
            Сборка <AutoMark g={g} field="build" />
          </h3>
          <p className="muted small">Укажи вражеских чемпионов, и сборка подстроится: защита, антихил, пробивание.</p>
          <EnemyPicker value={enemies} onChange={setEnemies} exclude={champ.id} />
          <BuildBlock build={g.build} />
        </div>
      )}

      {section === "skills" && <SkillsTab g={g} />}
      {section === "matchups" && <MatchupsTab g={g} />}
    </div>
  );
}
