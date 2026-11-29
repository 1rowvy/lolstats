import { useGameData } from "../lib/data";
import { championIcon, itemIcon, runeIcon, stripHtml, summonerIcon, type Champion } from "../lib/ddragon";
import { useNav } from "../lib/nav";
import { SHARDS } from "../lib/builds";

export function ItemIcon({ id, size = 40, count, clickable = true }: { id: string; size?: number; count?: number; clickable?: boolean }) {
  const { version, items } = useGameData();
  const nav = useNav();
  const item = items[id];
  const title = item ? `${item.name} — ${item.gold.total} зол.${item.plaintext ? `\n${item.plaintext}` : ""}` : `Предмет ${id}`;
  return (
    <button
      type="button"
      className="icon-btn"
      title={title}
      onClick={clickable && item ? () => nav.openItem(id) : undefined}
      style={{ width: size, height: size, cursor: clickable && item ? "pointer" : "default" }}
    >
      <img src={itemIcon(version, id)} alt={item?.name ?? id} width={size} height={size} loading="lazy" />
      {count && count > 1 ? <span className="icon-count">{count}</span> : null}
    </button>
  );
}

export function ChampionIcon({ champ, size = 48 }: { champ: Champion; size?: number }) {
  const { version } = useGameData();
  return <img className="champ-icon" src={championIcon(version, champ)} alt={champ.name} width={size} height={size} loading="lazy" />;
}

export function SummonerIcon({ id, size = 36 }: { id: string; size?: number }) {
  const { version, summoners } = useGameData();
  const s = summoners[id];
  if (!s) return null;
  return (
    <img
      className="round-icon"
      src={summonerIcon(version, s)}
      alt={s.name}
      title={`${s.name}\n${stripHtml(s.description)}`}
      width={size}
      height={size}
    />
  );
}

export function RuneIcon({ id, size = 32 }: { id: number; size?: number }) {
  const { runes, runeTrees } = useGameData();
  const r = runes[id];
  const tree = runeTrees.find((t) => t.id === id);
  const shard = SHARDS[id];
  const icon = r?.icon ?? tree?.icon ?? shard?.icon;
  const name = r?.name ?? tree?.name ?? shard?.name ?? String(id);
  if (!icon) return null;
  return (
    <img
      className="round-icon rune"
      src={runeIcon(icon)}
      alt={name}
      title={r ? `${r.name}\n${stripHtml(r.shortDesc)}` : name}
      width={size}
      height={size}
    />
  );
}
