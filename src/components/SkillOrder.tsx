import type { SkillOrder } from "../lib/builds";
import { useGameData } from "../lib/data";
import { spellIcon, type Champion } from "../lib/ddragon";
import type { SpellKey } from "../data/champions/types";

const KEYS: SpellKey[] = ["Q", "W", "E", "R"];

export function SkillOrderTable({ champ, order }: { champ: Champion; order: SkillOrder }) {
  const { version } = useGameData();
  return (
    <div className="skill-order">
      <p className="max-order">
        Порядок прокачки:{" "}
        {order.maxOrder.map((k, i) => (
          <span key={k}>
            {i > 0 && " → "}
            <kbd>{k}</kbd>
          </span>
        ))}
      </p>
      <table>
        <thead>
          <tr>
            <th />
            {order.levels.map((_, i) => (
              <th key={i}>{i + 1}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {KEYS.map((k, si) => (
            <tr key={k}>
              <th className="skill-head">
                <img src={spellIcon(version, champ.spells[si])} alt={champ.spells[si].name} title={champ.spells[si].name} width={28} height={28} />
                <kbd>{k}</kbd>
              </th>
              {order.levels.map((lk, i) => (
                <td key={i} className={lk === k ? `on key-${k}` : ""}>
                  {lk === k ? k : ""}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="pick-reason">{order.reason}</p>
    </div>
  );
}
