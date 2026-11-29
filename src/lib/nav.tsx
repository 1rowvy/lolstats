import { createContext, useContext } from "react";

export type Tab = "home" | "champions" | "guide" | "items" | "learn" | "quiz" | "champselect" | "live" | "stats" | "settings";

export interface Nav {
  tab: Tab;
  go: (tab: Tab) => void;
  openChampion: (id: string) => void;
  openItem: (id: string) => void;
  /** open a learning article (or the glossary) */
  openArticle: (id: string) => void;
  /** open a quiz by id */
  openQuiz: (id: string) => void;
  /** open the post-game breakdown of a saved match (null: the statistics overview) */
  openMatch: (id: string | null) => void;
  championId: string | null;
  itemId: string | null;
  articleId: string | null;
  quizId: string | null;
  matchId: string | null;
}

export const NavContext = createContext<Nav | null>(null);

export function useNav(): Nav {
  const nav = useContext(NavContext);
  if (!nav) throw new Error("useNav outside NavContext");
  return nav;
}
