import { Fragment } from "react";
import { useGameData } from "../lib/data";
import { spellIcon, type Champion } from "../lib/ddragon";
import type { ComboKey } from "../data/champions/types";
import { SummonerIcon } from "./Icons";

const INDEX: Record<string, number> = { Q: 0, W: 1, E: 2, R: 3 };

function Step({ champ, k }: { champ: Champion; k: ComboKey }) {
  const { version, summoners } = useGameData();
  if (k === "AA") {
    return (
      <span className="combo-step" title="Обычная атака: щёлкни правой кнопкой мыши по врагу">
        <span className="combo-aa">⚔</span>
        <kbd>ПКМ</kbd>
      </span>
    );
  }
  if (k.startsWith("S")) {
    const id = k.slice(1);
    return (
      <span className="combo-step" title={summoners[id]?.name}>
        <SummonerIcon id={id} size={36} />
        <kbd>{summoners[id]?.name ?? id}</kbd>
      </span>
    );
  }
  const key = k[0];
  const spell = champ.spells[INDEX[key]];
  const recast = k.length > 1;
  return (
    <span className="combo-step" title={`${spell.name}${recast ? " (повторно)" : ""}`}>
      <img src={spellIcon(version, spell)} alt={spell.name} width={36} height={36} />
      <kbd>
        {key}
        {recast ? "×2" : ""}
      </kbd>
    </span>
  );
}

export function ComboKeys({ champ, keys }: { champ: Champion; keys: ComboKey[] }) {
  return (
    <div className="combo-keys">
      {keys.map((k, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="combo-arrow">→</span>}
          <Step champ={champ} k={k} />
        </Fragment>
      ))}
    </div>
  );
}
