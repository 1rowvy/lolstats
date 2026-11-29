import type { Build, Pick } from "../lib/builds";
import { useGameData } from "../lib/data";
import { ItemIcon, SummonerIcon } from "./Icons";

function ItemRow({ pick, index }: { pick: Pick; index?: number }) {
  const { items } = useGameData();
  const item = items[pick.id];
  return (
    <li className={`pick ${pick.adapted ? "adapted" : ""}`}>
      {index !== undefined && <span className="pick-num">{index}</span>}
      <ItemIcon id={pick.id} count={pick.count} />
      <div className="pick-text">
        <div className="pick-name">
          {item?.name ?? pick.id}
          {pick.count && pick.count > 1 ? ` ×${pick.count}` : ""}
          {item && <span className="gold">{item.gold.total}</span>}
          {pick.adapted && <span className="tag tag-adapted">под врагов</span>}
        </div>
        <div className="pick-reason">{pick.reason}</div>
      </div>
    </li>
  );
}

export function BuildBlock({ build }: { build: Build }) {
  const { summoners } = useGameData();
  return (
    <div className="build">
      {build.notes.length > 0 && (
        <ul className="notes">
          {build.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}

      <div className="build-strip" aria-label="Полная сборка">
        {[...build.start].map((p) => (
          <ItemIcon key={`s${p.id}`} id={p.id} size={32} count={p.count} />
        ))}
        <span className="strip-arrow">→</span>
        {build.core.map((p) => (
          <ItemIcon key={p.id} id={p.id} size={44} />
        ))}
        {build.boots && <ItemIcon id={build.boots.id} size={44} />}
        {build.late.map((p) => (
          <ItemIcon key={p.id} id={p.id} size={44} />
        ))}
      </div>

      <section>
        <h4>Стартовые предметы</h4>
        <ul className="picks">
          {build.start.map((p) => (
            <ItemRow key={p.id} pick={p} />
          ))}
        </ul>
      </section>

      <section>
        <h4>Ключевые предметы (по порядку)</h4>
        <ul className="picks">
          {build.core.map((p, i) => (
            <ItemRow key={p.id} pick={p} index={i + 1} />
          ))}
        </ul>
      </section>

      {build.boots && (
        <section>
          <h4>Ботинки</h4>
          <p className="muted small">Обычно покупают после первого ключевого предмета или раньше, если нужно быстрее ходить.</p>
          <ul className="picks">
            <ItemRow pick={build.boots} />
          </ul>
        </section>
      )}

      <section>
        <h4>Дальше</h4>
        <ul className="picks">
          {build.late.map((p, i) => (
            <ItemRow key={p.id} pick={p} index={i + 4} />
          ))}
        </ul>
      </section>

      {build.situational.length > 0 && (
        <section>
          <h4>Ситуативные предметы</h4>
          <ul className="picks">
            {build.situational.map((p) => (
              <ItemRow key={p.id} pick={p} />
            ))}
          </ul>
        </section>
      )}

      <section>
        <h4>Заклинания призывателя</h4>
        <ul className="picks">
          {build.summoners.map((s) => (
            <li key={s.id} className={`pick ${s.adapted ? "adapted" : ""}`}>
              <SummonerIcon id={s.id} size={40} />
              <div className="pick-text">
                <div className="pick-name">
                  {summoners[s.id]?.name}
                  {s.adapted && <span className="tag tag-adapted">под врагов</span>}
                </div>
                <div className="pick-reason">{s.reason}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
