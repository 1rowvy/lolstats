// Charts of the post-game breakdown, plain SVG. Colors validated for the dark surface:
// our team #0fa597, enemies #e2585a (diverging pair around a gray zero line).
// Every chart has a crosshair tooltip; shapes (▲ / ✕ / ■) back up the colors.

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { LocalMatch, MatchMark, MatchSample } from "../lib/storage";
import { useGameData } from "../lib/data";
import { itemIcon } from "../lib/ddragon";
import { formatTime } from "../lib/live";

const ALLY = "#0fa597";
const ENEMY = "#e2585a";
const MUTED = "#8c97ab";

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(800);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(320, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceStep(max: number, count = 3): number {
  const raw = max / count;
  const p = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? raw;
}

const k = (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(Math.abs(v) >= 10000 ? 0 : 1)}k` : `${Math.round(v)}`);

function nearest(tl: MatchSample[], t: number): MatchSample {
  return tl.reduce((b, s) => (Math.abs(s.t - t) < Math.abs(b.t - t) ? s : b));
}

function Tooltip({ x, width, children }: { x: number; width: number; children: ReactNode }) {
  const left = x > width - 220 ? x - 212 : x + 12;
  return (
    <div className="chart-tip" style={{ left }}>
      {children}
    </div>
  );
}

const MARK_NAMES: Record<MatchMark["k"], string> = {
  kill: "Убийство",
  death: "Смерть",
  assist: "Помощь",
  dragon: "Дракон",
  baron: "Барон",
  herald: "Герольд",
  grubs: "Личинки",
  turret: "Башня",
  inhib: "Ингибитор",
};

/** Gold advantage of the team over time, with rows of the player's kills/deaths, items and objectives. */
export function GameFlowChart({ m }: { m: LocalMatch }) {
  const { version, items, champions } = useGameData();
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const tl = m.timeline ?? [];
  if (tl.length < 2) return <p className="muted">Для этого матча нет записи хода игры.</p>;

  const padL = 74;
  const padR = 16;
  const plotH = 190;
  const rowH = 30;
  const rowsTop = plotH + 34;
  const height = rowsTop + rowH * 3 + 22;
  const end = Math.max(m.duration, tl[tl.length - 1].t);
  const x = (t: number) => padL + (t / end) * (width - padL - padR);

  const maxAbs = Math.max(1000, ...tl.map((s) => Math.abs(s.diff)));
  const step = niceStep(maxAbs);
  const top = Math.ceil(maxAbs / step) * step;
  const y = (v: number) => 10 + ((top - v) / (2 * top)) * (plotH - 20);
  const zero = y(0);
  const ticks: number[] = [];
  for (let v = -top; v <= top + 1e-6; v += step) ticks.push(v);

  const pts = tl.map((s) => [x(s.t), y(s.diff)] as const);
  const line = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join("");
  const area = `${line}L${pts[pts.length - 1][0].toFixed(1)},${zero}L${pts[0][0].toFixed(1)},${zero}Z`;

  const minutes: number[] = [];
  const every = end > 35 * 60 ? 10 : 5;
  for (let mi = 0; mi * 60 <= end; mi += every) minutes.push(mi);

  const me = (m.marks ?? []).filter((x) => x.k === "kill" || x.k === "death" || x.k === "assist");
  const objs = (m.marks ?? []).filter((x) => !(x.k === "kill" || x.k === "death" || x.k === "assist"));
  const rowY = (i: number) => rowsTop + rowH * i + rowH / 2;

  const hs = hover !== null ? nearest(tl, hover) : null;
  const near = <T extends { t: number }>(list: T[]): T[] => (hs ? list.filter((e) => Math.abs(e.t - hs.t) <= 15) : []);

  return (
    <div className="chart" ref={ref}>
      <div className="chart-legend">
        <span><i style={{ background: ALLY }} /> Преимущество нашей команды</span>
        <span><i style={{ background: ENEMY }} /> Преимущество врагов</span>
        <span className="muted small">по стоимости предметов в таблице счёта</span>
      </div>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label="Разница в золоте между командами по ходу матча"
        onPointerMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = e.clientX - r.left;
          setHover(px < padL ? null : ((px - padL) / (width - padL - padR)) * end);
        }}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <clipPath id="gf-above">
            <rect x={0} y={0} width={width} height={zero} />
          </clipPath>
          <clipPath id="gf-below">
            <rect x={0} y={zero} width={width} height={plotH} />
          </clipPath>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={padL} x2={width - padR} y1={y(v)} y2={y(v)} className={v === 0 ? "axis-zero" : "grid"} />
            <text x={padL - 8} y={y(v) + 4} textAnchor="end" className="axis-label">
              {v > 0 ? "+" : ""}
              {k(v)}
            </text>
          </g>
        ))}
        <path d={area} fill={ALLY} opacity={0.3} clipPath="url(#gf-above)" />
        <path d={area} fill={ENEMY} opacity={0.3} clipPath="url(#gf-below)" />
        <path d={line} fill="none" stroke={ALLY} strokeWidth={2} clipPath="url(#gf-above)" />
        <path d={line} fill="none" stroke={ENEMY} strokeWidth={2} clipPath="url(#gf-below)" />

        {["Ты", "Предметы", "Объекты"].map((label, i) => (
          <g key={label}>
            <line x1={padL} x2={width - padR} y1={rowY(i)} y2={rowY(i)} className="grid dotted" />
            <text x={8} y={rowY(i) + 4} className="axis-label row-label">
              {label}
            </text>
          </g>
        ))}
        {me.map((e, i) =>
          e.k === "death" ? (
            <g key={i} transform={`translate(${x(e.t)},${rowY(0)})`} stroke={ENEMY} strokeWidth={2.5} strokeLinecap="round">
              <line x1={-5} y1={-5} x2={5} y2={5} />
              <line x1={-5} y1={5} x2={5} y2={-5} />
            </g>
          ) : (
            <path
              key={i}
              d={`M${x(e.t)},${rowY(0) - 7}l6,11h-12z`}
              fill={e.k === "kill" ? ALLY : "none"}
              stroke={e.k === "kill" ? "#151e2e" : ALLY}
              strokeWidth={e.k === "kill" ? 1.5 : 1.5}
            />
          ),
        )}
        {(m.buys ?? []).map((b, i) => (
          <image key={b.id + i} href={itemIcon(version, b.id)} x={x(b.t) - 11} y={rowY(1) - 11} width={22} height={22} />
        ))}
        {objs.map((o, i) => {
          const big = o.k === "dragon" || o.k === "baron" || o.k === "herald" || o.k === "grubs";
          const s = big ? 12 : 8;
          return (
            <g key={i}>
              <rect x={x(o.t) - s / 2} y={rowY(2) - s / 2} width={s} height={s} rx={2} fill={o.ally ? ALLY : ENEMY} stroke="#151e2e" strokeWidth={1.5} />
              {big && (
                <text x={x(o.t)} y={rowY(2) + 3.5} textAnchor="middle" className="mark-letter">
                  {o.k === "dragon" ? "Д" : o.k === "baron" ? "Б" : o.k === "herald" ? "Г" : "Л"}
                </text>
              )}
            </g>
          );
        })}

        {minutes.map((mi) => (
          <text key={mi} x={x(mi * 60)} y={height - 4} textAnchor="middle" className="axis-label">
            {mi}
          </text>
        ))}

        {hs && (
          <g pointerEvents="none">
            <line x1={x(hs.t)} x2={x(hs.t)} y1={6} y2={rowsTop + rowH * 3} className="crosshair" />
            <circle cx={x(hs.t)} cy={y(hs.diff)} r={4.5} fill={hs.diff >= 0 ? ALLY : ENEMY} stroke="#151e2e" strokeWidth={2} />
          </g>
        )}
      </svg>
      {hs && (
        <Tooltip x={x(hs.t)} width={width}>
          <div className="muted small">{formatTime(hs.t)}</div>
          <div>
            <b>{hs.diff === 0 ? "поровну" : `${hs.diff > 0 ? "+" : "−"}${k(Math.abs(hs.diff))}`}</b>{" "}
            <span className="muted">{hs.diff >= 0 ? "у нашей команды" : "у врагов"}</span>
          </div>
          <div>
            <b>{hs.cs}</b> <span className="muted">CS ·</span> <b>{hs.lvl}</b> <span className="muted">уровень</span>
          </div>
          {near(me).map((e, i) => (
            <div key={`m${i}`} className="small">
              {MARK_NAMES[e.k]}
              {e.by && e.by !== "turret" ? ` (${champions[e.by]?.name ?? e.by})` : e.by === "turret" ? " (башня)" : ""}
            </div>
          ))}
          {near(m.buys ?? []).map((b, i) => (
            <div key={`b${i}`} className="small">
              Куплен: {items[b.id]?.name ?? b.id}
            </div>
          ))}
          {near(objs).map((o, i) => (
            <div key={`o${i}`} className="small">
              {MARK_NAMES[o.k]}: {o.ally ? "наши" : "враги"}
            </div>
          ))}
        </Tooltip>
      )}
      <div className="chart-legend small">
        <span>▲ убийство ({m.kills})</span>
        <span>△ помощь ({m.assists})</span>
        <span>
          <span style={{ color: ENEMY }}>✕</span> смерть ({m.deaths})
        </span>
        <span>■ объекты: наши / вражеские · Д — дракон, Б — Барон</span>
      </div>
    </div>
  );
}

/** Own CS over time against the lane opponent and the beginner target. */
export function FarmChart({ m, target, opponentName }: { m: LocalMatch; target: number | null; opponentName: string | null }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const tl = m.timeline ?? [];
  if (tl.length < 2) return <p className="muted">Для этого матча нет записи хода игры.</p>;
  const padL = 44;
  const padR = 110;
  const height = 240;
  const plotB = height - 26;
  const end = tl[tl.length - 1].t;
  const hasOpp = tl.some((s) => s.oppCs !== null);
  const maxCs = Math.max(10, ...tl.map((s) => Math.max(s.cs, s.oppCs ?? 0)), target ? (target * end) / 60 : 0);
  const step = niceStep(maxCs, 4);
  const top = Math.ceil(maxCs / step) * step;
  const x = (t: number) => padL + (t / end) * (width - padL - padR);
  const y = (v: number) => 8 + ((top - v) / top) * (plotB - 8);
  const path = (get: (s: MatchSample) => number | null) =>
    tl
      .filter((s) => get(s) !== null)
      .map((s, i) => `${i ? "L" : "M"}${x(s.t).toFixed(1)},${y(get(s)!).toFixed(1)}`)
      .join("");
  const ticks: number[] = [];
  for (let v = 0; v <= top + 1e-6; v += step) ticks.push(v);
  const last = tl[tl.length - 1];
  const hs = hover !== null ? nearest(tl, hover) : null;
  const targetAt = (t: number) => (target ? (target * t) / 60 : 0);

  return (
    <div className="chart" ref={ref}>
      <div className="chart-legend">
        <span><i className="line" style={{ background: ALLY }} /> Ты</span>
        {hasOpp && <span><i className="line" style={{ background: ENEMY }} /> {opponentName ?? "Оппонент"}</span>}
        {target && <span><i className="line dashed" /> Цель {target} в минуту</span>}
      </div>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label="Добитые миньоны по ходу матча"
        onPointerMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = e.clientX - r.left;
          setHover(px < padL ? null : ((px - padL) / (width - padL - padR)) * end);
        }}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line x1={padL} x2={width - padR} y1={y(v)} y2={y(v)} className={v === 0 ? "axis-zero" : "grid"} />
            <text x={padL - 8} y={y(v) + 4} textAnchor="end" className="axis-label">
              {v}
            </text>
          </g>
        ))}
        {target && <line x1={x(0)} y1={y(0)} x2={x(end)} y2={y(targetAt(end))} stroke={MUTED} strokeWidth={1.5} strokeDasharray="5 5" />}
        {hasOpp && <path d={path((s) => s.oppCs)} fill="none" stroke={ENEMY} strokeWidth={2} />}
        <path d={path((s) => s.cs)} fill="none" stroke={ALLY} strokeWidth={2} />
        {/* Direct labels at the line ends */}
        <text x={x(end) + 8} y={y(last.cs) + 4} className="end-label">
          ты {last.cs}
        </text>
        {hasOpp && last.oppCs !== null && (
          <text x={x(end) + 8} y={y(last.oppCs) + (Math.abs(last.oppCs - last.cs) < top / 14 ? (last.oppCs > last.cs ? -8 : 16) : 4)} className="end-label">
            {opponentName ?? "оппонент"} {last.oppCs}
          </text>
        )}
        {Array.from({ length: Math.floor(end / 300) + 1 }, (_, i) => i * 5).map((mi) => (
          <text key={mi} x={x(mi * 60)} y={height - 6} textAnchor="middle" className="axis-label">
            {mi}
          </text>
        ))}
        {hs && (
          <g pointerEvents="none">
            <line x1={x(hs.t)} x2={x(hs.t)} y1={6} y2={plotB} className="crosshair" />
            <circle cx={x(hs.t)} cy={y(hs.cs)} r={4.5} fill={ALLY} stroke="#151e2e" strokeWidth={2} />
            {hs.oppCs !== null && <circle cx={x(hs.t)} cy={y(hs.oppCs)} r={4.5} fill={ENEMY} stroke="#151e2e" strokeWidth={2} />}
          </g>
        )}
      </svg>
      {hs && (
        <Tooltip x={x(hs.t)} width={width}>
          <div className="muted small">{formatTime(hs.t)}</div>
          <div>
            <b>{hs.cs}</b> <span className="muted">ты</span>
          </div>
          {hs.oppCs !== null && (
            <div>
              <b>{hs.oppCs}</b> <span className="muted">{opponentName ?? "оппонент"}</span>
            </div>
          )}
          {target && (
            <div>
              <b>{Math.round(targetAt(hs.t))}</b> <span className="muted">цель</span>
            </div>
          )}
        </Tooltip>
      )}
    </div>
  );
}
