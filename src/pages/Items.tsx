import { useMemo, useState } from "react";
import { useGameData } from "../lib/data";
import { cleanDescription, itemTier, stripHtml, type Item, type ItemTier } from "../lib/ddragon";
import { useNav } from "../lib/nav";
import { ItemIcon } from "../components/Icons";

const TIERS: { tier: ItemTier; name: string; hint: string }[] = [
  { tier: "starter", name: "Стартовые", hint: "Покупаются в начале игры, на первые 400–500 золота." },
  { tier: "consumable", name: "Расходники", hint: "Исчезают после использования: зелья, эликсиры, тотемы контроля." },
  { tier: "trinket", name: "Аксессуары", hint: "Бесплатные тотемы в отдельном слоте." },
  { tier: "boots", name: "Ботинки", hint: "Одна пара на чемпиона. Дают скорость передвижения и ещё один бонус." },
  { tier: "legendary", name: "Легендарные", hint: "Готовые дорогие предметы. Основа сборки, до 5–6 штук." },
  { tier: "epic", name: "Эпические", hint: "Промежуточные части легендарных предметов." },
  { tier: "basic", name: "Базовые", hint: "Самые простые и дешёвые компоненты." },
];

const STAT_FILTERS: { tag: string; name: string }[] = [
  { tag: "Damage", name: "Сила атаки" },
  { tag: "CriticalStrike", name: "Крит" },
  { tag: "AttackSpeed", name: "Скорость атаки" },
  { tag: "ArmorPenetration", name: "Пробивание брони" },
  { tag: "LifeSteal", name: "Вампиризм" },
  { tag: "SpellDamage", name: "Сила умений" },
  { tag: "MagicPenetration", name: "Маг. пробивание" },
  { tag: "Mana", name: "Мана" },
  { tag: "AbilityHaste", name: "Ускорение умений" },
  { tag: "Health", name: "Здоровье" },
  { tag: "Armor", name: "Броня" },
  { tag: "SpellBlock", name: "Сопр. магии" },
  { tag: "NonbootsMovement", name: "Скорость передвижения" },
];

function RecipeTree({ id, depth = 0 }: { id: string; depth?: number }) {
  const { items } = useGameData();
  const item = items[id];
  if (!item) return null;
  const parts = item.from ?? [];
  const componentsCost = parts.reduce((s, p) => s + (items[p]?.gold.total ?? 0), 0);
  return (
    <div className="tree-node">
      <div className="tree-item">
        <ItemIcon id={id} size={depth === 0 ? 44 : 36} />
        <div>
          <div className="pick-name">{item.name}</div>
          <div className="muted small">
            {item.gold.total} зол.
            {parts.length > 0 && ` (сборка ${item.gold.total - componentsCost})`}
          </div>
        </div>
      </div>
      {parts.length > 0 && depth < 3 && (
        <div className="tree-children">
          {parts.map((p, i) => (
            <RecipeTree key={`${p}-${i}`} id={p} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

function ItemDetail({ item }: { item: Item }) {
  const { items } = useGameData();
  const into = (item.into ?? []).filter((id) => items[id]);
  return (
    <div className="item-detail card">
      <div className="item-head">
        <ItemIcon id={item.id} size={64} clickable={false} />
        <div>
          <h2>{item.name}</h2>
          <div className="muted">
            Цена <span className="gold">{item.gold.total}</span> · продажа {item.gold.sell}
          </div>
          {item.plaintext && <p className="plaintext">{item.plaintext}</p>}
        </div>
      </div>
      <div className="dd-text" dangerouslySetInnerHTML={{ __html: cleanDescription(item.description) }} />
      {(item.from?.length ?? 0) > 0 && (
        <>
          <h4>Из чего собирается</h4>
          <p className="muted small">«Сборка» — сколько золота нужно доплатить, когда все части уже куплены.</p>
          <RecipeTree id={item.id} />
        </>
      )}
      {into.length > 0 && (
        <>
          <h4>Во что улучшается</h4>
          <div className="icon-row">
            {into.map((id) => (
              <ItemIcon key={id} id={id} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default function Items() {
  const { items } = useGameData();
  const nav = useNav();
  const [query, setQuery] = useState("");
  const [stat, setStat] = useState<string | null>(null);
  const selected = nav.itemId ? items[nav.itemId] : undefined;

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = Object.values(items).filter((it) => {
      if (stat && !it.tags.includes(stat)) return false;
      if (!q) return true;
      return it.name.toLowerCase().includes(q) || stripHtml(it.description).toLowerCase().includes(q);
    });
    const byTier = new Map<ItemTier, Item[]>();
    for (const it of list) {
      const t = itemTier(it);
      if (!byTier.has(t)) byTier.set(t, []);
      byTier.get(t)!.push(it);
    }
    for (const arr of byTier.values()) arr.sort((a, b) => a.gold.total - b.gold.total || a.name.localeCompare(b.name, "ru"));
    return byTier;
  }, [items, query, stat]);

  return (
    <div className="page items-page">
      <header className="page-head">
        <h1>Предметы</h1>
        <p className="muted">Все предметы Ущелья призывателей в текущем патче. Нажми на предмет, чтобы увидеть описание и рецепт.</p>
      </header>
      <div className="filters">
        <input className="search" type="search" placeholder="Поиск по названию или описанию…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="chips">
          {STAT_FILTERS.map((f) => (
            <button key={f.tag} className={`chip ${stat === f.tag ? "on" : ""}`} onClick={() => setStat(stat === f.tag ? null : f.tag)}>
              {f.name}
            </button>
          ))}
        </div>
      </div>
      <div className="items-layout">
        <div className="items-list">
          {TIERS.map(({ tier, name, hint }) => {
            const list = grouped.get(tier);
            if (!list?.length) return null;
            return (
              <section key={tier}>
                <h3 title={hint}>
                  {name} <span className="muted small">{list.length}</span>
                </h3>
                <p className="muted small">{hint}</p>
                <div className="item-grid">
                  {list.map((it) => (
                    <div key={it.id} className={`item-cell ${selected?.id === it.id ? "on" : ""}`}>
                      <ItemIcon id={it.id} size={44} />
                      <span className="gold small">{it.gold.total}</span>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
          {grouped.size === 0 && <p className="empty">Ничего не нашлось.</p>}
        </div>
        <aside className="items-side">
          {selected ? <ItemDetail item={selected} /> : <p className="muted card">Выбери предмет слева.</p>}
        </aside>
      </div>
    </div>
  );
}
