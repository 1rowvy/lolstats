// In-game overlay. The main window computes what to show and sends it to the overlay window with a
// Tauri event; the overlay only draws it. Only static guide data and the player's own state:
// the build with the next item, gold still needed, and the skill order from the guide.

import { useEffect, useMemo, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { emitTo, listen } from "@tauri-apps/api/event";
import { useGameData } from "./data";
import { useLive } from "./liveSession";
import { buildModel, buyOrder, nextBuy } from "./live";
import { resolveGuide } from "./guides";
import { championIcon, itemIcon } from "./ddragon";
import { useStored } from "./storage";
import type { SpellKey } from "../data/champions/types";

export type OverlayPlace = "left" | "right" | "top-right";

export const OVERLAY_PLACES: Record<OverlayPlace, string> = {
  left: "Слева, под портретами союзников",
  right: "Справа, над мини-картой",
  "top-right": "Справа сверху",
};

export interface OverlaySettings {
  enabled: boolean;
  place: OverlayPlace;
}

const DEFAULT_SETTINGS: OverlaySettings = { enabled: false, place: "right" };

export function useOverlaySettings() {
  return useStored<OverlaySettings>("overlay", DEFAULT_SETTINGS);
}

export interface OverlayState {
  champion: { name: string; icon: string };
  level: number;
  gold: number;
  next: { name: string; icon: string; missing: number; affordable: boolean; part: string | null } | null;
  build: { icon: string; owned: boolean; next: boolean }[];
  skills: SpellKey[];
}

const EVENT = "overlay-state";

/** Runs in the main window: shows/hides the overlay window and keeps it fed with data. */
export function OverlaySync() {
  const data = useGameData();
  const live = useLive();
  const [settings] = useOverlaySettings();
  const model = live.game ? buildModel(data, live.game, live.myRole) : null;
  const active = settings.enabled && !!model && !live.finished && isTauri();

  const champ = model?.me.champ ?? null;
  const role = model?.me.role ?? null;
  const enemyKey = model?.enemies.map((e) => e.champ?.id).join(",") ?? "";
  const guide = useMemo(
    () => (model && champ && role ? resolveGuide(data, champ, role, model.enemies.map((e) => e.champ).filter((c) => !!c)) : null),
    // the enemy list changes identity every poll; the ids do not
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, champ, role, enemyKey],
  );

  useEffect(() => {
    if (!isTauri()) return;
    if (active) invoke("overlay_show", { place: settings.place }).catch(() => {});
    else invoke("overlay_hide").catch(() => {});
  }, [active, settings.place]);

  useEffect(() => {
    if (!active || !model || !guide || !champ) return;
    const buy = nextBuy(data, guide.build, model.me.itemIds, model.gold);
    const state: OverlayState = {
      champion: { name: champ.name, icon: championIcon(data.version, champ) },
      level: model.me.raw.level,
      gold: model.gold,
      next: buy
        ? {
            name: buy.item.name,
            icon: itemIcon(data.version, buy.item.id),
            missing: Math.max(0, buy.missing - model.gold),
            affordable: buy.affordable,
            part: buy.part?.name ?? null,
          }
        : null,
      build: buyOrder(guide.build).map((p) => ({
        icon: itemIcon(data.version, p.id),
        owned: model.me.itemIds.includes(p.id),
        next: buy?.pick.id === p.id,
      })),
      skills: guide.skills.levels,
    };
    emitTo("overlay", EVENT, state).catch(() => {});
  });

  return null;
}

const DD = "https://ddragon.leagueoflegends.com/cdn/16.23.1/img";
const SAMPLE: OverlayState = {
  champion: { name: "Гарен", icon: `${DD}/champion/Garen.png` },
  level: 7,
  gold: 1227,
  next: { name: "Костолом", icon: `${DD}/item/3071.png`, missing: 623, affordable: false, part: "Пламя" },
  build: ["3071", "3047", "6333", "3053", "3742", "6694"].map((id, i) => ({ icon: `${DD}/item/${id}.png`, owned: false, next: i === 0 })),
  skills: ["Q", "E", "W", "E", "E", "R", "E", "Q", "E", "Q", "R", "Q", "Q", "W", "W", "R", "W", "W"],
};

/** Runs in the overlay window (`index.html?overlay`). */
export function OverlayApp() {
  const [s, setS] = useState<OverlayState | null>(null);
  useEffect(() => {
    document.documentElement.classList.add("overlay-mode");
    // Dev only: in a plain browser show a sample, to work on the look without the game.
    if (import.meta.env.DEV && !isTauri()) setS(SAMPLE);
    if (!isTauri()) return;
    const un = listen<OverlayState>(EVENT, (e) => setS(e.payload));
    return () => {
      un.then((f) => f());
    };
  }, []);
  if (!s) return null;
  return (
    <div className="ov">
      <div className="ov-head">
        <img src={s.champion.icon} alt="" width={28} height={28} />
        <b>{s.champion.name}</b>
        <span className="ov-gold">{s.gold} зол.</span>
      </div>
      {s.next ? (
        <div className="ov-next">
          <img src={s.next.icon} alt="" width={40} height={40} />
          <div>
            <div className="ov-name">{s.next.name}</div>
            {s.next.affordable ? (
              <div className="ov-ok">золота хватает</div>
            ) : (
              <div>
                ещё <b>{s.next.missing}</b> зол.{s.next.part && <span className="ov-muted"> · можно взять {s.next.part}</span>}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="ov-ok">Сборка готова</div>
      )}
      <div className="ov-build">
        {s.build.map((b, i) => (
          <img key={i} src={b.icon} alt="" width={28} height={28} className={b.owned ? "owned" : b.next ? "next" : ""} />
        ))}
      </div>
      <div className="ov-skills" title="Порядок умений из гайда">
        {s.skills.map((k, i) => (
          <span key={i} className={`key-${k} ${i + 1 === s.level ? "now" : ""} ${i + 1 < s.level ? "past" : ""}`}>
            {k}
          </span>
        ))}
      </div>
    </div>
  );
}
