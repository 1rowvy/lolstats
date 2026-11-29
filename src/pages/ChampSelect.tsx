// Champion select helper: while the player picks in the client, show the guide of the hovered champion,
// the build adapted to the enemies already locked in, runes, skill order and the lane matchup.

import { useEffect, useMemo, useState } from "react";
import { useGameData } from "../lib/data";
import { useNav } from "../lib/nav";
import { useClient } from "../lib/clientSession";
import { buildCsModel, PHASE_NAMES, TIMER_PHASES, type CsModel, type CsSlot } from "../lib/champSelect";
import { resolveGuide, type ResolvedGuide } from "../lib/guides";
import { useFavorites } from "../lib/storage";
import { hasHandGuide } from "../data/champions";
import { championRoles, ROLES, ROLE_NAMES, ROLE_SHORT, type Role } from "../data/roles";
import { ROLE_TASKS } from "../data/archetypes";
import { ChampionIcon } from "../components/Icons";
import { BuildBlock } from "../components/BuildBlock";
import { RunesBlock } from "../components/RunesBlock";
import { SkillOrderTable } from "../components/SkillOrder";
import type { Champion } from "../lib/ddragon";

const BEGINNER_POOL = ["Garen", "Malphite", "Darius", "Warwick", "Amumu", "MasterYi", "Annie", "Lux", "Malzahar", "MissFortune", "Ashe", "Caitlyn", "Leona", "Soraka", "Morgana"];

function NotInSelect() {
  const client = useClient();
  const [role, setRole] = useState<Role>("top");
  // Dev only: `#champselect/top` starts the demo right away (handy for screenshots).
  useEffect(() => {
    const [tab, r] = location.hash.slice(1).split("/");
    if (import.meta.env.DEV && tab === "champselect" && ROLES.includes(r as Role)) client.startDemo(r as Role);
    // run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const name = client.summoner?.gameName
    ? `${client.summoner.gameName}${client.summoner.tagLine ? `#${client.summoner.tagLine}` : ""}`
    : client.summoner?.displayName;
  return (
    <>
      <div className="card live-wait">
        {client.connected ? <span className="cs-status on" /> : <div className="spinner" />}
        <div>
          {client.connected ? (
            <>
              <h3>Клиент LoL подключён{name ? `: ${name}` : ""}</h3>
              <p>
                Сейчас клиент {PHASE_NAMES[client.phase ?? ""] ?? client.phase ?? "в главном меню"}. Когда начнётся выбор чемпиона,
                эта вкладка откроется сама: наведи курсор на чемпиона в клиенте, и здесь появится его гайд, сборка под
                врагов и руны.
              </p>
            </>
          ) : (
            <>
              <h3>Жду клиент League of Legends</h3>
              <p>
                Запусти клиент LoL на этом компьютере, приложение найдёт его само. Когда начнётся выбор чемпиона, здесь
                появится гайд выбранного чемпиона, сборка под врагов, руны и советы против оппонента по линии.
              </p>
            </>
          )}
          <p className="muted small">
            Приложение только читает данные клиента и ничего в нём не меняет: руны и заклинания выставляй сам, по подсказкам
            отсюда. Имена других игроков не показываются.
            {client.error && <span className="offline"> Ошибка: {client.error}</span>}
          </p>
        </div>
      </div>
      <div className="card">
        <h3>Демо выбора чемпиона</h3>
        <p className="muted">
          Симуляция выбора чемпиона примерно на минуту: баны, пики союзников и врагов, твой выбор. Потом сразу начнётся
          демо-матч в Live-тренере.
        </p>
        <div className="live-controls">
          <label>
            Моя роль{" "}
            <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_NAMES[r]}
                </option>
              ))}
            </select>
          </label>
          <button onClick={() => client.startDemo(role)}>▶ Запустить демо</button>
        </div>
      </div>
    </>
  );
}

function Slot({ s, enemy }: { s: CsSlot; enemy?: boolean }) {
  const nav = useNav();
  return (
    <div className={`cs-slot ${s.me ? "me" : ""} ${s.hovering ? "hover" : ""} ${s.picking ? "picking" : ""}`}>
      {s.champ ? (
        <button className="icon-link" onClick={() => nav.openChampion(s.champ!.id)} title={`Гайд: ${s.champ.name}`}>
          <ChampionIcon champ={s.champ} size={48} />
        </button>
      ) : (
        <div className="cs-empty">{s.picking ? "…" : "?"}</div>
      )}
      <div className="small">
        <div>{s.champ?.name ?? (enemy ? (s.picking ? "выбирает" : "скрыт") : s.picking ? "выбирает" : "—")}</div>
        <div className="muted">
          {s.role ? ROLE_SHORT[s.role] : ""}
          {s.me && " · ты"}
          {s.hovering && " · наводит"}
        </div>
      </div>
    </div>
  );
}

function Teams({ m }: { m: CsModel }) {
  return (
    <div className="card cs-teams">
      <div>
        <h4>Твоя команда</h4>
        {m.allies.map((s, i) => (
          <Slot key={i} s={s} />
        ))}
      </div>
      <div>
        <h4>Враги</h4>
        {m.enemies.map((s, i) => (
          <Slot key={i} s={s} enemy />
        ))}
        {m.enemies.every((e) => !e.champ) && (
          <p className="muted small">Врагов видно, только когда они зафиксируют выбор. В режиме «вслепую» их покажут уже на загрузке.</p>
        )}
      </div>
      {m.bans.length > 0 && (
        <div className="cs-bans">
          <h4>Запрещены</h4>
          <div className="icon-row">
            {m.bans.map((c) => (
              <span key={c.id} className="cs-ban" title={c.name}>
                <ChampionIcon champ={c} size={32} />
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** What to pick when nothing is hovered yet: favorites and the beginner pool for the role. */
function Suggestions({ role }: { role: Role | null }) {
  const { champions } = useGameData();
  const { favorites } = useFavorites();
  const nav = useNav();
  const fits = (id: string) => !role || championRoles(id, champions[id]?.tags)[0] === role || championRoles(id, champions[id]?.tags).includes(role);
  const ids = [...new Set([...favorites, ...BEGINNER_POOL])].filter((id) => champions[id] && fits(id)).slice(0, 10);
  return (
    <div className="card">
      <h3>Кого взять{role ? ` на роль «${ROLE_SHORT[role]}»` : ""}?</h3>
      {role && <p className="muted small">{ROLE_TASKS[role]}</p>}
      <p>
        Наведи курсор на чемпиона в клиенте, и здесь сразу появится его гайд. Для новичка лучше всего брать одного-двух
        знакомых чемпионов: так ты думаешь об игре, а не о кнопках.
      </p>
      <div className="pool">
        {ids.map((id) => (
          <button key={id} className="champ-card small" onClick={() => nav.openChampion(id)}>
            <div className="champ-card-img">
              <ChampionIcon champ={champions[id]} size={56} />
              {hasHandGuide(id) && <span className="badge-guide">✎</span>}
            </div>
            <span className="champ-card-name">{champions[id].name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Opponent({ g, opponent }: { g: ResolvedGuide; opponent: Champion | null }) {
  if (!opponent) {
    return (
      <div className="card">
        <h3>Оппонент по линии</h3>
        <p className="muted">Пока неизвестен. Он появится здесь, когда враги зафиксируют выбор.</p>
      </div>
    );
  }
  const matchup = g.matchups.find((x) => x.champion === opponent.id);
  return (
    <div className="card">
      <h3>Оппонент по линии</h3>
      <div className="live-vs">
        <ChampionIcon champ={g.champion} size={44} />
        <span className="muted">против</span>
        <ChampionIcon champ={opponent} size={44} />
        <b>{opponent.name}</b>
        {matchup && <span className={`tag ${matchup.difficulty === "hard" ? "bad" : "good"}`}>{matchup.difficulty === "hard" ? "тяжело" : "легко"}</span>}
      </div>
      {matchup && <p>{matchup.tip}</p>}
      {opponent.enemytips.length > 0 && (
        <>
          <h4>Как играть против (советы Riot)</h4>
          <ul className="tips">
            {opponent.enemytips.slice(0, 3).map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function MyChampion({ m, champ, role }: { m: CsModel; champ: Champion; role: Role }) {
  const data = useGameData();
  const nav = useNav();
  const client = useClient();
  const enemyKey = m.enemies.map((e) => e.champ?.id ?? "").join(",");
  const g = useMemo(
    () => resolveGuide(data, champ, role, m.enemies.map((e) => e.champ).filter((c): c is Champion => !!c)),
    // the enemy list changes identity every poll; the ids do not
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, champ, role, enemyKey],
  );
  return (
    <>
      <div className="card cs-hero">
        <ChampionIcon champ={champ} size={72} />
        <div>
          <h2>
            {champ.name} <span className="muted small">{m.me.hovering ? "наводишь" : "выбран"}</span>
          </h2>
          <div className="tags">
            {g.hand ? <span className="tag tag-hand">Ручной гайд</span> : <span className="tag tag-auto">Автоматический гайд</span>}
            {!m.positions && (
              <select className="chip-select" value={role} onChange={(e) => client.setMyRole(e.target.value as Role)} title="Роль, под которую подбирается сборка">
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_SHORT[r]}
                  </option>
                ))}
              </select>
            )}
            {m.positions && <span className="tag">{ROLE_SHORT[role]}</span>}
          </div>
          <p className="guide-summary">{g.summary}</p>
          <button className="link" onClick={() => nav.openChampion(champ.id)}>
            Открыть полный гайд →
          </button>
        </div>
      </div>
      <div className="guide-cols">
        <div className="col">
          <div className="card">
            <h3>Начало игры (уровни 1–5)</h3>
            <p>{g.gamePlan.early}</p>
          </div>
          <div className="card">
            <h3>Сборка</h3>
            <p className="muted small">
              {m.enemies.some((e) => e.champ)
                ? "Подстроена под врагов, которых уже видно. Обновится, когда выберут остальных."
                : "Базовая: враги ещё не выбрали. Сборка подстроится, когда они зафиксируют выбор."}
            </p>
            <BuildBlock build={g.build} />
          </div>
        </div>
        <div className="col">
          <Opponent g={g} opponent={m.opponent} />
          <div className="card">
            <h3>Руны</h3>
            <p className="muted small">Выставь эту страницу рун в клиенте сам: приложение ничего не меняет в игре.</p>
            <RunesBlock page={g.runes} />
          </div>
          <div className="card">
            <h3>Порядок умений</h3>
            <SkillOrderTable champ={champ} order={g.skills} />
          </div>
        </div>
      </div>
    </>
  );
}

function InSelect({ m }: { m: CsModel }) {
  const client = useClient();
  const champ = m.me.champ;
  const role = m.me.role ?? (champ ? championRoles(champ.id, champ.tags)[0] : null);
  return (
    <>
      <div className="live-controls">
        {client.demo && <span className="tag">демо</span>}
        <b>{TIMER_PHASES[m.timerPhase] ?? "Выбор чемпиона"}</b>
        {m.timeLeft > 0 && <span className="muted">осталось {m.timeLeft} с</span>}
        {client.demo && <button onClick={client.stopDemo}>Остановить</button>}
      </div>
      <Teams m={m} />
      {champ && role ? <MyChampion m={m} champ={champ} role={role} /> : <Suggestions role={role} />}
    </>
  );
}

export default function ChampSelect() {
  const data = useGameData();
  const client = useClient();
  const model = client.session ? buildCsModel(data, client.session, client.myRole) : null;
  return (
    <div className="page">
      <header className="page-head">
        <h1>Выбор чемпиона</h1>
        <p className="muted">Гайд, сборка под врагов и руны прямо во время выбора чемпиона в клиенте.</p>
      </header>
      {model ? <InSelect m={model} /> : <NotInSelect />}
    </div>
  );
}
