// Live coach page: what is happening in the running match and what to do next, always with the reason.

import { useEffect, useMemo, useState } from "react";
import { useGameData } from "../lib/data";
import { useNav } from "../lib/nav";
import { useLive } from "../lib/liveSession";
import { resolveGuide, type ResolvedGuide } from "../lib/guides";
import {
  buildModel,
  buyOrder,
  coachTips,
  CS_TARGET,
  csPerMin,
  feedLine,
  formatTime,
  nextBuy,
  objectives,
  type LiveModel,
  type NextBuy,
  type PlayerView,
} from "../lib/live";
import { DEMO_DURATION } from "../lib/liveDemo";
import { useLocalHistory } from "../lib/storage";
import { OVERLAY_PLACES, useOverlaySettings, type OverlayPlace } from "../lib/overlay";
import { isTauri } from "@tauri-apps/api/core";
import { ROLES, ROLE_SHORT, type Role } from "../data/roles";
import { ChampionIcon, ItemIcon } from "../components/Icons";
import { ComboKeys } from "../components/ComboKeys";

const DEMO_CHAMPS = ["Garen", "Malphite", "Darius", "Warwick", "Amumu", "MasterYi", "Annie", "Lux", "Malzahar", "MissFortune", "Ashe", "Caitlyn", "Leona", "Soraka", "Morgana"];
const SPEEDS = [1, 5, 10, 30];
const TRINKETS = new Set(["3340", "3363", "3364", "3330"]);

const MODES: Record<string, string> = { CLASSIC: "Ущелье призывателей", ARAM: "ARAM", PRACTICETOOL: "Тренировка", TUTORIAL: "Обучение" };

function Waiting() {
  const { championList } = useGameData();
  const live = useLive();
  const [champ, setChamp] = useState("Garen");
  // Dev only: `#live/Garen` starts a demo match right away (handy for screenshots).
  useEffect(() => {
    const [tab, id] = location.hash.slice(1).split("/");
    if (import.meta.env.DEV && tab === "live" && id) live.startDemo(id);
    // run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const options = DEMO_CHAMPS.map((id) => championList.find((c) => c.id === id)).filter((c) => !!c);
  return (
    <>
      <div className="card live-wait">
        <div className="spinner" />
        <div>
          <h3>Жду начала матча</h3>
          <p>
            Запусти матч в League of Legends на этом компьютере: как только загрузится карта, здесь появятся твой фарм,
            золото, следующая покупка и советы. Можно играть и против ботов, и в тренировочном режиме.
          </p>
          <p className="muted small">
            Данные берутся из официального Live Client API игры: только то, что ты и так видишь в игре (таблица по Tab,
            лента убийств, своё золото). Приложение ничего не нажимает и не меняет в игре.
            {live.error && <span className="offline"> Ошибка: {live.error}</span>}
          </p>
        </div>
      </div>
      <div className="card">
        <h3>Демо-матч</h3>
        <p className="muted">
          Симуляция матча в ускоренном времени, чтобы посмотреть, как работает тренер, без запущенной игры.
        </p>
        <div className="live-controls">
          <label>
            Мой чемпион{" "}
            <select value={champ} onChange={(e) => setChamp(e.target.value)}>
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <button onClick={() => live.startDemo(champ)}>▶ Запустить демо</button>
        </div>
      </div>
      <OverlayCard />
      <History />
    </>
  );
}

function OverlayCard() {
  const [settings, setSettings] = useOverlaySettings();
  return (
    <div className="card">
      <h3>Оверлей в игре</h3>
      <p className="muted small">
        Маленькая панель поверх игры: следующий предмет, сколько золота не хватает, сборка и порядок умений из гайда. Клики
        проходят сквозь неё. Чтобы панель была видна, в настройках LoL выбери режим экрана «Без рамки».
      </p>
      <div className="live-controls">
        <label className="check">
          <input type="checkbox" checked={settings.enabled} onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })} />
          Показывать во время матча
        </label>
        <select value={settings.place} onChange={(e) => setSettings({ ...settings, place: e.target.value as OverlayPlace })}>
          {(Object.keys(OVERLAY_PLACES) as OverlayPlace[]).map((p) => (
            <option key={p} value={p}>
              {OVERLAY_PLACES[p]}
            </option>
          ))}
        </select>
      </div>
      {!isTauri() && <p className="muted small">Оверлей работает только в приложении, не в браузере.</p>}
    </div>
  );
}

function History() {
  const [history, setHistory] = useLocalHistory();
  const { champions } = useGameData();
  const nav = useNav();
  if (!history.length) return null;
  return (
    <div className="card">
      <h3>Последние матчи</h3>
      <table className="live-table">
        <thead>
          <tr>
            <th>Чемпион</th>
            <th>Итог</th>
            <th>У/С/П</th>
            <th>CS/мин</th>
            <th>Обзор</th>
            <th>Время</th>
            <th>Дата</th>
          </tr>
        </thead>
        <tbody>
          {history.slice(0, 10).map((m) => {
            const c = champions[m.champion];
            return (
              <tr key={m.id} className="clickable" onClick={() => nav.openMatch(m.id)} title="Открыть разбор матча">
                <td>
                  {c ? (
                    <span className="live-champ">
                      <ChampionIcon champ={c} size={26} /> {c.name}
                    </span>
                  ) : (
                    m.champion
                  )}
                  {m.demo && <span className="tag">демо</span>}
                </td>
                <td className={m.result === "win" ? "good" : m.result === "lose" ? "bad" : "muted"}>
                  {m.result === "win" ? "Победа" : m.result === "lose" ? "Поражение" : "—"}
                </td>
                <td>
                  {m.kills}/{m.deaths}/{m.assists}
                </td>
                <td>{csPerMin(m.cs, m.duration).toFixed(1)}</td>
                <td>{m.wardScore}</td>
                <td>{formatTime(m.duration)}</td>
                <td className="muted">{new Date(m.date).toLocaleDateString("ru-RU")}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <button className="link small" onClick={() => setHistory([])}>
        Очистить историю
      </button>
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "good" | "bad" }) {
  return (
    <div className="live-stat">
      <div className="muted small">{label}</div>
      <div className={`live-stat-value ${tone ?? ""}`}>{value}</div>
      {sub && <div className="muted small">{sub}</div>}
    </div>
  );
}

function TopBar({ m }: { m: LiveModel }) {
  const live = useLive();
  const s = m.me.raw.scores;
  const csm = csPerMin(s.creepScore, m.time);
  const target = m.me.role ? CS_TARGET[m.me.role] : null;
  return (
    <div className="card live-top">
      {m.me.champ && <ChampionIcon champ={m.me.champ} size={64} />}
      <div className="live-top-name">
        <h3>{m.me.champName}</h3>
        <select value={m.me.role ?? ""} onChange={(e) => live.setMyRole((e.target.value || null) as Role | null)} title="Роль, по которой подбираются цель по фарму, оппонент и сборка">
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_SHORT[r]}
            </option>
          ))}
        </select>
      </div>
      <Stat label="Время" value={formatTime(m.time)} sub={MODES[m.mode] ?? m.mode} />
      <Stat label="У / С / П" value={`${s.kills} / ${s.deaths} / ${s.assists}`} />
      <Stat
        label="Фарм"
        value={`${s.creepScore}`}
        sub={target ? `${csm.toFixed(1)}/мин, цель ${target}` : `${csm.toFixed(1)}/мин`}
        tone={target && m.time > 240 ? (csm >= target ? "good" : csm < target - 1.5 ? "bad" : undefined) : undefined}
      />
      <Stat label="Золото" value={`${m.gold}`} />
      <Stat label="Уровень" value={`${m.me.raw.level}`} />
      <Stat label="Обзор" value={`${s.wardScore}`} />
      {m.me.raw.isDead && <Stat label="Возрождение" value={`${Math.ceil(m.me.raw.respawnTimer)} с`} tone="bad" />}
    </div>
  );
}

function BuyCard({ buy, guide, m }: { buy: NextBuy | null; guide: ResolvedGuide; m: LiveModel }) {
  const order = buyOrder(guide.build);
  return (
    <div className="card">
      <h3>Следующая покупка</h3>
      {!buy ? (
        <p>Сборка из гайда готова! Теперь можно продать ботинки на последние минуты или докупить ситуативный предмет.</p>
      ) : (
        <>
          <div className="live-buy">
            <ItemIcon id={buy.item.id} size={56} />
            <div>
              <div className="pick-name">
                {buy.item.name} <span className="gold">{buy.item.gold.total}</span>
                {buy.pick.adapted && <span className="tag tag-adapted">под врагов</span>}
              </div>
              {buy.affordable ? (
                <div className="good">Золота хватает на этот предмет.</div>
              ) : (
                <div>
                  Не хватает <span className="gold">{buy.missing - m.gold}</span> золота
                  {buy.missing < buy.item.gold.total && <span className="muted"> (части уже куплены, осталось {buy.missing})</span>}
                </div>
              )}
              {buy.part && (
                <div className="small">
                  Уже сейчас можно купить часть: <b>{buy.part.name}</b> <span className="gold">{buy.part.gold.total}</span>. Части дают
                  статы сразу, а их цена вычитается из целого предмета.
                </div>
              )}
              <div className="pick-reason">{buy.pick.reason}</div>
            </div>
          </div>
          <div className="progress">
            <div className="progress-bar" style={{ width: `${Math.min(100, (m.gold / Math.max(1, buy.missing)) * 100)}%` }} />
          </div>
        </>
      )}
      <h4>Сборка ({buy ? buy.done : order.length} из {order.length})</h4>
      <div className="build-strip">
        {order.map((p) => (
          <span key={p.id} className={m.me.itemIds.includes(p.id) ? "live-owned" : buy?.pick.id === p.id ? "live-next" : "live-todo"}>
            <ItemIcon id={p.id} size={38} />
          </span>
        ))}
      </div>
      <p className="muted small">
        Сборка из гайда, подстроенная под вражескую команду этого матча. Если ты купил другой предмет, ничего страшного: просто
        держись следующих пунктов.
      </p>
    </div>
  );
}

function Tips({ m, guide, buy }: { m: LiveModel; guide: ResolvedGuide; buy: NextBuy | null }) {
  const tips = coachTips(m, buy);
  const combo = guide.combos[0];
  return (
    <div className="card">
      <h3>Советы сейчас</h3>
      {tips.length === 0 ? (
        <p className="muted">
          {m.ended ? "Матч завершён." : "Всё идёт хорошо. Добивай миньонов, следи за картой и ставь тотемы."}
        </p>
      ) : (
        <ul className="live-tips">
          {tips.map((t) => (
            <li key={t.id} className={`live-tip tip-${t.level}`}>
              <div className="live-tip-title">{t.title}</div>
              <div className="small">{t.why}</div>
            </li>
          ))}
        </ul>
      )}
      {combo && m.me.champ && (
        <>
          <h4>Комбо: {combo.name}</h4>
          <ComboKeys champ={m.me.champ} keys={combo.keys} />
          <p className="small muted">{combo.when}</p>
        </>
      )}
    </div>
  );
}

function Opponent({ m, guide }: { m: LiveModel; guide: ResolvedGuide }) {
  const o = m.opponent;
  if (!o) {
    return (
      <div className="card">
        <h3>Оппонент по линии</h3>
        <p className="muted">Не удалось понять, кто твой оппонент. Выбери свою роль вверху.</p>
      </div>
    );
  }
  const me = m.me;
  const matchup = guide.matchups.find((x) => x.champion === o.champ?.id);
  const rows: [string, number, number, string][] = [
    ["Фарм", me.raw.scores.creepScore, o.raw.scores.creepScore, ""],
    ["Убийства", me.raw.scores.kills, o.raw.scores.kills, ""],
    ["Смерти", me.raw.scores.deaths, o.raw.scores.deaths, "less"],
    ["Предметы, зол.", me.itemGold, o.itemGold, ""],
  ];
  return (
    <div className="card">
      <h3>Оппонент по линии</h3>
      <div className="live-vs">
        {me.champ && <ChampionIcon champ={me.champ} size={44} />}
        <span className="muted">против</span>
        {o.champ && <ChampionIcon champ={o.champ} size={44} />}
        <b>{o.champName}</b>
        {o.raw.isDead && <span className="tag">мёртв {Math.ceil(o.raw.respawnTimer)} с</span>}
      </div>
      <table className="live-table">
        <tbody>
          {rows.map(([label, a, b, less]) => {
            const better = less ? a < b : a > b;
            const worse = less ? a > b : a < b;
            return (
              <tr key={label}>
                <td className="muted">{label}</td>
                <td className={better ? "good" : worse ? "bad" : ""}>{a}</td>
                <td>{b}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {matchup ? (
        <p className="small">
          <b>{matchup.difficulty === "hard" ? "Тяжёлый матчап." : "Удобный матчап."}</b> {matchup.tip}
        </p>
      ) : (
        o.champ?.enemytips[0] && (
          <p className="small">
            <b>Как играть против:</b> {o.champ.enemytips.slice(0, 2).join(" ")}
          </p>
        )
      )}
    </div>
  );
}

function Objectives({ m }: { m: LiveModel }) {
  return (
    <div className="card">
      <h3>Объекты</h3>
      <ul className="live-obj">
        {objectives(m).map((o) => (
          <li key={o.name} title={o.note}>
            <span>{o.name}</span>
            <b>{o.at === null ? "можно брать" : `≈ ${formatTime(o.at)}`}</b>
          </li>
        ))}
      </ul>
      <p className="muted small">Примерное время по ленте убийств. Точное время смотри в игре.</p>
    </div>
  );
}

function TeamTable({ title, players }: { title: string; players: PlayerView[] }) {
  return (
    <div>
      <h4>{title}</h4>
      <table className="live-table live-team">
        <tbody>
          {players.map((p) => (
            <tr key={p.name} className={`${p.me ? "me" : ""} ${p.raw.isDead ? "dead" : ""}`}>
              <td>{p.champ && <ChampionIcon champ={p.champ} size={28} />}</td>
              <td>
                {p.champName}
                <div className="muted small">{p.role ? ROLE_SHORT[p.role] : ""}</div>
              </td>
              <td>{p.raw.level}</td>
              <td>
                {p.raw.scores.kills}/{p.raw.scores.deaths}/{p.raw.scores.assists}
              </td>
              <td>{p.raw.scores.creepScore}</td>
              <td className="live-items">
                {p.itemIds
                  .filter((id) => !TRINKETS.has(id))
                  .map((id, i) => (
                    <ItemIcon key={`${id}-${i}`} id={id} size={24} />
                  ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Feed({ m }: { m: LiveModel }) {
  const lines = m.events
    .map((e) => feedLine(m, e))
    .filter((l) => !!l)
    .reverse()
    .slice(0, 14);
  return (
    <div className="card">
      <h3>События</h3>
      <ul className="live-feed">
        {lines.map((l) => (
          <li key={l.id} className={l.tone}>
            <span className="muted">{formatTime(l.time)}</span> {l.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Game({ m }: { m: LiveModel }) {
  const data = useGameData();
  const nav = useNav();
  const live = useLive();
  const champ = m.me.champ;
  const role = m.me.role;
  const enemyKey = m.enemies.map((e) => e.champ?.id).join(",");
  const guide = useMemo(
    () => (champ && role ? resolveGuide(data, champ, role, m.enemies.map((e) => e.champ).filter((c) => !!c)) : null),
    // the enemy list changes identity every poll; the ids do not
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, champ, role, enemyKey],
  );
  const buy = guide ? nextBuy(data, guide.build, m.me.itemIds, m.gold) : null;

  return (
    <>
      {live.finished ? (
        <div className={`warn live-end ${m.ended ?? ""}`}>
          <b>{m.ended === "win" ? "Победа!" : m.ended === "lose" ? "Поражение." : "Матч завершён."}</b> Итоги сохранены.
          <button onClick={() => nav.openMatch("latest")}>Разбор матча →</button>
          <button onClick={live.stop}>Закрыть</button>
        </div>
      ) : (
        live.source === "demo" && (
          <div className="live-controls">
            <span className="tag">демо</span>
            <span className="muted small">Скорость:</span>
            {SPEEDS.map((s) => (
              <button key={s} className={`chip ${live.demoSpeed === s ? "on" : ""}`} onClick={() => live.setDemoSpeed(s)}>
                ×{s}
              </button>
            ))}
            <span className="muted small">до конца {formatTime(DEMO_DURATION - m.time)}</span>
            <button onClick={live.stop}>Остановить</button>
          </div>
        )
      )}
      <TopBar m={m} />
      {m.map !== 11 && <div className="warn">Это не Ущелье призывателей: сборка и советы рассчитаны на обычную карту.</div>}
      {!guide ? (
        <div className="card">Не удалось определить чемпиона.</div>
      ) : (
        <div className="guide-cols live-cols">
          <div className="col">
            <Tips m={m} guide={guide} buy={buy} />
            <BuyCard buy={buy} guide={guide} m={m} />
          </div>
          <div className="col">
            <Opponent m={m} guide={guide} />
            <Objectives m={m} />
            <Feed m={m} />
            <OverlayCard />
            {champ && (
              <button className="link" onClick={() => nav.openChampion(champ.id)}>
                Открыть полный гайд: {champ.name} →
              </button>
            )}
          </div>
          <div className="card wide live-teams">
            <TeamTable title="Твоя команда" players={m.allies} />
            <TeamTable title="Враги" players={m.enemies} />
          </div>
        </div>
      )}
    </>
  );
}

export default function Live() {
  const data = useGameData();
  const live = useLive();
  const model = live.game ? buildModel(data, live.game, live.myRole) : null;
  return (
    <div className="page">
      <header className="page-head">
        <h1>Live-тренер</h1>
        <p className="muted">Подсказки во время матча: фарм, золото, следующая покупка и что делать прямо сейчас.</p>
      </header>
      {model ? (
        <Game m={model} />
      ) : live.game ? (
        <div className="card">
          <p>Матч идёт, но тренер работает только когда ты играешь сам (не в режиме наблюдателя).</p>
        </div>
      ) : (
        <Waiting />
      )}
    </div>
  );
}
