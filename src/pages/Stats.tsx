// Statistics: overview of the matches saved by the live coach, and the post-game breakdown of each one.

import { useEffect, useMemo, useState } from "react";
import { useGameData } from "../lib/data";
import { useNav } from "../lib/nav";
import { saveLocalMatch, useLocalHistory, type LocalMatch } from "../lib/storage";
import { championSplash } from "../lib/ddragon";
import { CS_TARGET, csPerMin, formatTime } from "../lib/live";
import { factors, gradeMatch, instantDemoMatch, killParticipation, storyLine, type Grade } from "../lib/matchReport";
import { ROLE_SHORT, type Role } from "../data/roles";
import { ChampionIcon, ItemIcon } from "../components/Icons";
import { FarmChart, GameFlowChart } from "../components/MatchCharts";

type Section = "review" | "farm" | "deaths" | "build";

const SECTIONS: [Section, string][] = [
  ["review", "Разбор"],
  ["farm", "Фарм"],
  ["deaths", "Смерти"],
  ["build", "Сборка"],
];

const dateFmt = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });

function GradeRing({ g, size = 112 }: { g: Grade; size?: number }) {
  const r = size / 2 - 8;
  const c = 2 * Math.PI * r;
  return (
    <div className="grade" style={{ width: size }}>
      <svg width={size} height={size} role="img" aria-label={`Оценка ${g.letter}, ${g.score} из 100`}>
        <circle cx={size / 2} cy={size / 2} r={r} className="grade-track" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          className={`grade-arc grade-${g.letter}`}
          strokeDasharray={`${(g.score / 100) * c} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <text x="50%" y="48%" textAnchor="middle" dominantBaseline="middle" className="grade-letter">
          {g.letter}
        </text>
        <text x="50%" y="72%" textAnchor="middle" className="grade-score">
          {g.score} / 100
        </text>
      </svg>
      <div className="grade-caption">оценка за игру</div>
    </div>
  );
}

function ResultBadge({ m }: { m: LocalMatch }) {
  if (!m.result) return <span className="badge-result">ЗАВЕРШЁН</span>;
  return <span className={`badge-result ${m.result}`}>{m.result === "win" ? "ПОБЕДА" : "ПОРАЖЕНИЕ"}</span>;
}

function Hero({ m, g }: { m: LocalMatch; g: Grade }) {
  const data = useGameData();
  const champ = data.champions[m.champion];
  const kp = killParticipation(m);
  return (
    <div className="match-hero" style={champ ? { backgroundImage: `url(${championSplash(champ)})` } : undefined}>
      <div className="match-hero-shade" />
      <div className="match-hero-content">
        <div className="match-meta">
          <ResultBadge m={m} />
          <span>
            {m.role ? ROLE_SHORT[m.role as Role] : ""} · {dateFmt(m.date)} · {formatTime(m.duration)}
          </span>
          {m.demo && <span className="tag">демо</span>}
        </div>
        <h1 className="match-title">{champ?.name ?? m.champion}</h1>
        <p className="match-story">{storyLine(m, data)}</p>
        <div className="match-stats">
          <div>
            <b>
              {m.kills}/{m.deaths}/{m.assists}
            </b>
            <span>У / С / П</span>
          </div>
          <div>
            <b>{csPerMin(m.cs, m.duration).toFixed(1)}</b>
            <span>CS в минуту</span>
          </div>
          {m.netWorth !== undefined && (
            <div>
              <b>{(m.netWorth / 1000).toFixed(1)}k</b>
              <span>золото</span>
            </div>
          )}
          {kp !== null && (
            <div>
              <b>{Math.round(kp * 100)}%</b>
              <span>участие</span>
            </div>
          )}
        </div>
      </div>
      <GradeRing g={g} />
    </div>
  );
}

function Review({ m, g, history }: { m: LocalMatch; g: Grade; history: LocalMatch[] }) {
  const f = factors(m, history);
  const lost = m.result === "lose";
  return (
    <>
      <div className="card">
        <h3>Ход игры</h3>
        <GameFlowChart m={m} />
      </div>
      <div className="guide-cols">
        <div className="card">
          <div className="factors-head">
            <h3 className={lost ? "bad" : "good"}>
              {!m.result ? "Что получилось" : lost ? "Почему проиграл" : f.list.some((x) => x.good) || !f.list.length ? "Почему выиграл" : "Победа, но есть что улучшить"}
            </h3>
            <span className="muted small">{f.basis}</span>
          </div>
          {f.list.length === 0 ? (
            <p className="muted">Эта игра похожа на твои обычные: явных отличий нет.</p>
          ) : (
            <ul className="factors">
              {f.list.map((x) => (
                <li key={x.title} className={x.good ? "plus" : "minus"}>
                  <span className="factor-sign">{x.good ? "+" : "−"}</span>
                  <div>
                    <div className="factor-title">{x.title}</div>
                    <div className="small muted">{x.detail}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="card">
          <h3>Из чего оценка</h3>
          <ul className="grade-parts">
            {g.parts.map((p) => (
              <li key={p.label}>
                <div className="grade-part-head">
                  <span>{p.label}</span>
                  <span className="muted small">{p.detail}</span>
                </div>
                <div className="meter" role="meter" aria-valuenow={Math.round(p.value * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={p.label}>
                  <div style={{ width: `${Math.max(2, p.value * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
          <p className="muted small">
            Оценка считается по твоим цифрам за эту игру и целям для новичка. Это подсказка, над чем работать, а не рейтинг.
          </p>
        </div>
      </div>
    </>
  );
}

function Farm({ m }: { m: LocalMatch }) {
  const { champions } = useGameData();
  const target = m.role ? CS_TARGET[m.role as Role] : null;
  const tl = m.timeline ?? [];
  const at10 = tl.length ? tl.reduce((b, s) => (Math.abs(s.t - 600) < Math.abs(b.t - 600) ? s : b)) : null;
  const opp = m.opponent ? champions[m.opponent] : null;
  return (
    <div className="card">
      <h3>Фарм</h3>
      <FarmChart m={m} target={target} opponentName={opp?.name ?? null} />
      {at10 && at10.t >= 480 && (
        <p>
          К 10-й минуте: <b>{at10.cs}</b> миньонов{target ? ` (цель ${target * 10})` : ""}
          {at10.oppCs !== null && opp ? `, у ${opp.name} ${at10.oppCs}` : ""}.{" "}
          {target && at10.cs < target * 10 * 0.75
            ? "Ранний фарм — самая важная часть линии: потренируй ласт-хит в тренировочном режиме, по 10 минут перед игрой."
            : ""}
        </p>
      )}
    </div>
  );
}

function Deaths({ m }: { m: LocalMatch }) {
  const { champions } = useGameData();
  const deaths = (m.marks ?? []).filter((x) => x.k === "death");
  if (!deaths.length) {
    return (
      <div className="card">
        <h3>Смерти</h3>
        <p>{m.deaths ? "Для этого матча нет подробностей о смертях." : "Ни одной смерти. Отличная игра!"}</p>
      </div>
    );
  }
  const phase = (t: number) =>
    t < 14 * 60
      ? "На линии: чаще всего это засада лесника или слишком глубокий заход к вражеской башне. Без обзора держись ближе к своей половине."
      : t < 25 * 60
        ? "Середина игры: опасно ходить одному по вражескому лесу и стоять на боковой линии, когда враги пропали с карты."
        : "Поздняя игра: таймер возрождения длинный, одна смерть может стоить Барона или ингибитора. Держись рядом с командой.";
  return (
    <div className="card">
      <h3>Смерти ({deaths.length})</h3>
      <ul className="deaths">
        {deaths.map((d, i) => {
          const c = d.by && d.by !== "turret" ? champions[d.by] : null;
          return (
            <li key={i}>
              <span className="death-time">{formatTime(d.t)}</span>
              {c ? <ChampionIcon champ={c} size={36} /> : <span className="cs-empty small">{d.by === "turret" ? "🗼" : "?"}</span>}
              <div>
                <div>{c ? `Убийца: ${c.name}` : d.by === "turret" ? "Убийца: башня" : "Убийца неизвестен"}</div>
                <div className="small muted">{phase(d.t)}</div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Build({ m }: { m: LocalMatch }) {
  const { items } = useGameData();
  const buys = m.buys ?? [];
  return (
    <div className="card">
      <h3>Сборка</h3>
      {buys.length ? (
        <ul className="picks">
          {buys.map((b, i) => (
            <li key={b.id + i} className="pick">
              <span className="pick-num">{formatTime(b.t)}</span>
              <ItemIcon id={b.id} />
              <div className="pick-text">
                <div className="pick-name">{items[b.id]?.name ?? b.id}</div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Ни одного готового предмета за игру.</p>
      )}
      <h4>Инвентарь в конце</h4>
      <div className="icon-row">
        {m.items.map((id, i) => (
          <ItemIcon key={id + i} id={id} />
        ))}
      </div>
    </div>
  );
}

function MatchView({ m, history }: { m: LocalMatch; history: LocalMatch[] }) {
  const nav = useNav();
  // Dev only: `#stats/example/<Champion>/<section>` opens a section directly (handy for screenshots).
  const [section, setSection] = useState<Section>(() => (import.meta.env.DEV && (location.hash.split("/")[3] as Section)) || "review");
  const g = useMemo(() => gradeMatch(m), [m]);
  return (
    <div className="page">
      <button className="link back" onClick={() => nav.openMatch(null)}>
        ← все матчи
      </button>
      <nav className="tabs pills">
        {SECTIONS.map(([s, label]) => (
          <button key={s} className={section === s ? "on" : ""} onClick={() => setSection(s)}>
            {label}
          </button>
        ))}
      </nav>
      <Hero m={m} g={g} />
      {section === "review" && <Review m={m} g={g} history={history} />}
      {section === "farm" && <Farm m={m} />}
      {section === "deaths" && <Deaths m={m} />}
      {section === "build" && <Build m={m} />}
    </div>
  );
}

function Overview({ history }: { history: LocalMatch[] }) {
  const data = useGameData();
  const nav = useNav();
  const [showDemo, setShowDemo] = useState(false);
  const list = history.filter((m) => showDemo || !m.demo);
  const done = list.filter((m) => m.result);
  const wins = done.filter((m) => m.result === "win").length;
  const sum = (f: (m: LocalMatch) => number) => list.reduce((s, m) => s + f(m), 0);
  const deaths = sum((m) => m.deaths);
  const kda = list.length ? (sum((m) => m.kills) + sum((m) => m.assists)) / Math.max(1, deaths) : 0;
  const csm = list.length ? sum((m) => csPerMin(m.cs, m.duration)) / list.length : 0;
  const example = () => {
    const m = instantDemoMatch(data, "Garen");
    if (m) {
      saveLocalMatch(m);
      nav.openMatch(m.id);
    }
  };

  return (
    <div className="page">
      <header className="page-head">
        <h1>Статистика</h1>
        <p className="muted">Матчи, которые видел Live-тренер на этом компьютере, и разбор каждого.</p>
      </header>
      <div className="live-controls">
        <label className="check">
          <input type="checkbox" checked={showDemo} onChange={(e) => setShowDemo(e.target.checked)} /> Показывать демо-матчи
        </label>
        <button onClick={example}>Пример разбора (демо)</button>
      </div>
      {list.length === 0 ? (
        <div className="card">
          <p>
            Пока нет сохранённых матчей. Запусти приложение перед игрой: Live-тренер запишет ход матча, и после игры здесь
            появится разбор — график игры, оценка и что пошло не так.
          </p>
          <p className="muted small">История через Riot API (все прошлые матчи по Riot ID) появится позже.</p>
        </div>
      ) : (
        <>
          <div className="tiles">
            <div className="tile">
              <b>{list.length}</b>
              <span>игр</span>
            </div>
            <div className="tile">
              <b>{done.length ? `${Math.round((wins / done.length) * 100)}%` : "—"}</b>
              <span>побед</span>
            </div>
            <div className="tile">
              <b>{kda.toFixed(2)}</b>
              <span>KDA</span>
            </div>
            <div className="tile">
              <b>{csm.toFixed(1)}</b>
              <span>CS в минуту</span>
            </div>
          </div>
          <div className="match-list">
            {list.map((m) => {
              const c = data.champions[m.champion];
              const g = gradeMatch(m);
              return (
                <button key={m.id} className={`match-row ${m.result ?? ""}`} onClick={() => nav.openMatch(m.id)}>
                  {c ? <ChampionIcon champ={c} size={44} /> : <span className="cs-empty" />}
                  <div className="match-row-main">
                    <b>{c?.name ?? m.champion}</b>
                    <span className="muted small">
                      {m.role ? ROLE_SHORT[m.role as Role] : ""} · {dateFmt(m.date)} · {formatTime(m.duration)}
                      {m.demo ? " · демо" : ""}
                    </span>
                  </div>
                  <ResultBadge m={m} />
                  <span className="match-row-stat">
                    {m.kills}/{m.deaths}/{m.assists}
                  </span>
                  <span className="match-row-stat">{csPerMin(m.cs, m.duration).toFixed(1)} CS/м</span>
                  <span className={`grade-chip grade-${g.letter}`}>{g.letter}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export default function Stats() {
  const nav = useNav();
  const data = useGameData();
  const [history] = useLocalHistory();
  // Dev only: `#stats/example` simulates a demo match and opens its breakdown (handy for screenshots).
  useEffect(() => {
    if (!import.meta.env.DEV || nav.matchId !== "example") return;
    const m = instantDemoMatch(data, location.hash.split("/")[2] || "Garen");
    if (m) {
      saveLocalMatch(m);
      nav.openMatch(m.id);
    }
    // run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Dev only: `#stats/latest` opens the newest match.
  const id = nav.matchId === "latest" ? history[0]?.id : nav.matchId;
  const match = id ? history.find((m) => m.id === id) : null;
  return match ? <MatchView m={match} history={history} /> : <Overview history={history} />;
}
