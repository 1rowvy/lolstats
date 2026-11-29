import { invoke, isTauri } from "@tauri-apps/api/core";

export type DdragonFile = "championFull" | "item" | "summoner" | "runesReforged";
export type Lang = "ru_RU" | "en_US";

export interface VersionInfo {
  version: string;
  /** true when the network failed and the version came from the disk cache */
  offline: boolean;
}

// In the app every request goes through Rust. Only when the frontend runs in a plain browser during
// development (`npm run dev`, for UI work without the Tauri window) do we fetch Data Dragon directly.
const browserDev = import.meta.env.DEV && !isTauri();
const DD = "https://ddragon.leagueoflegends.com";

export async function ddragonVersion(): Promise<VersionInfo> {
  if (browserDev) {
    const list: string[] = await (await fetch(`${DD}/api/versions.json`)).json();
    return { version: list[0], offline: false };
  }
  return invoke<VersionInfo>("ddragon_version");
}

/** Raw JSON text of a Data Dragon file (cached on disk by Rust). */
export async function ddragonFile(version: string, name: DdragonFile, lang: Lang = "ru_RU"): Promise<string> {
  if (browserDev) return (await fetch(`${DD}/cdn/${version}/data/${lang}/${name}.json`)).text();
  return invoke<string>("ddragon_file", { version, lang, name });
}

/** Raw JSON of the running match from the Live Client API, or null when no match is running. */
export async function liveGameData(): Promise<string | null> {
  // The game API exists only on the player's computer and only through Rust (self-signed certificate).
  if (!isTauri()) return null;
  return invoke<string | null>("live_game_data");
}

export type LcuResource = "phase" | "gameflow" | "champselect" | "summoner";

export interface LcuResponse {
  /** the League client is running and answered */
  connected: boolean;
  /** raw JSON, or null when the resource does not exist right now */
  body: string | null;
}

/** Read one allowlisted resource from the League client (read-only). */
export async function lcuGet(resource: LcuResource): Promise<LcuResponse> {
  if (!isTauri()) return { connected: false, body: null };
  return invoke<LcuResponse>("lcu_get", { resource });
}
