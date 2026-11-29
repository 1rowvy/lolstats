import { createContext, useContext } from "react";

export type Tab = "home" | "champions" | "guide" | "items" | "learn" | "quiz" | "champselect" | "live" | "stats" | "settings";

export interface Nav {
  tab: Tab;
  go: (tab: Tab) => void;
  openChampion: (id: string) => void;
  openItem: (id: string) => void;
  championId: string | null;
  itemId: string | null;
}

export const NavContext = createContext<Nav | null>(null);

export function useNav(): Nav {
  const nav = useContext(NavContext);
  if (!nav) throw new Error("useNav outside NavContext");
  return nav;
}
