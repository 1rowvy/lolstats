import { SHARDS, type Pick, type RunePage } from "../lib/builds";
import { useGameData } from "../lib/data";
import { stripHtml } from "../lib/ddragon";
import { RuneIcon } from "./Icons";

function RuneRow({ pick, big }: { pick: Pick<number>; big?: boolean }) {
  const { runes } = useGameData();
  const r = runes[pick.id];
  const name = r?.name ?? SHARDS[pick.id]?.name ?? String(pick.id);
  return (
    <li className="pick">
      <RuneIcon id={pick.id} size={big ? 48 : 32} />
      <div className="pick-text">
        <div className="pick-name">{name}</div>
        <div className="pick-reason">{pick.reason}</div>
        {big && r && <div className="pick-desc muted small">{stripHtml(r.shortDesc)}</div>}
      </div>
    </li>
  );
}

export function RunesBlock({ page }: { page: RunePage }) {
  const { runeTrees } = useGameData();
  const tree = (id: number) => runeTrees.find((t) => t.id === id);
  return (
    <div className="runes">
      <section>
        <h4 className="tree-title">
          <RuneIcon id={page.primaryTree} size={24} /> Основное дерево: {tree(page.primaryTree)?.name}
        </h4>
        <ul className="picks">
          <RuneRow pick={page.keystone} big />
          {page.primary.map((p) => (
            <RuneRow key={p.id} pick={p} />
          ))}
        </ul>
      </section>
      <section>
        <h4 className="tree-title">
          <RuneIcon id={page.secondaryTree} size={24} /> Дополнительное дерево: {tree(page.secondaryTree)?.name}
        </h4>
        <ul className="picks">
          {page.secondary.map((p) => (
            <RuneRow key={p.id} pick={p} />
          ))}
        </ul>
      </section>
      <section>
        <h4>Осколки</h4>
        <ul className="picks">
          {page.shards.map((p, i) => (
            <RuneRow key={`${i}-${p.id}`} pick={p} />
          ))}
        </ul>
      </section>
    </div>
  );
}
