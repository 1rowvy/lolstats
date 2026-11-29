import { useCallback, useMemo, useRef, useState } from "react";
import "./App.css";
import { DataProvider, useGameData } from "./lib/data";
import { NavContext, type Nav, type Tab } from "./lib/nav";
import Home from "./pages/Home";
import Champions from "./pages/Champions";
import ChampionGuide from "./pages/ChampionGuide";
import Items from "./pages/Items";
import Placeholder from "./pages/Placeholder";
import Learn from "./pages/Learn";
import Quiz from "./pages/Quiz";

const MENU: { tab: Tab; label: string; icon: string }[] = [
  { tab: "home", label: "Главная", icon: "⌂" },
  { tab: "champions", label: "Чемпионы", icon: "♟" },
  { tab: "items", label: "Предметы", icon: "⚔" },
  { tab: "learn", label: "Обучение", icon: "✎" },
  { tab: "quiz", label: "Квизы", icon: "?" },
  { tab: "champselect", label: "Выбор чемпиона", icon: "◎" },
  { tab: "live", label: "Live-тренер", icon: "▶" },
  { tab: "stats", label: "Статистика", icon: "▤" },
  { tab: "settings", label: "Настройки", icon: "⚙" },
];

const PLACEHOLDERS: Partial<Record<Tab, [string, string]>> = {
  champselect: ["Выбор чемпиона", "Подключение к клиенту LoL: гайд и сборка под врагов прямо на стадии выбора."],
  live: ["Live-тренер", "Подсказки во время матча: фарм, золото, следующая покупка."],
  stats: ["Статистика", "Твои матчи, винрейт, KDA и советы, что улучшить."],
  settings: ["Настройки", "Riot ID, регион, ключ API, цель по фарму."],
};

function Shell() {
  const { version, offline } = useGameData();
  // Dev only: `#guide/Garen` or `#items/3031` opens a page directly (handy for screenshots).
  const [initTab, initId] = import.meta.env.DEV ? location.hash.slice(1).split("/") : [];
  const [tab, setTab] = useState<Tab>((initTab as Tab) || "home");
  const [championId, setChampionId] = useState<string | null>(initTab === "guide" ? initId : null);
  const [itemId, setItemId] = useState<string | null>(initTab === "items" ? initId : null);
  const [articleId, setArticleId] = useState<string | null>(initTab === "learn" ? initId : null);
  const [quizId, setQuizId] = useState<string | null>(initTab === "quiz" ? initId : null);
  const mainRef = useRef<HTMLElement>(null);

  const go = useCallback((t: Tab) => {
    setTab(t);
    mainRef.current?.scrollTo(0, 0);
  }, []);

  const nav: Nav = useMemo(
    () => ({
      tab,
      go,
      championId,
      itemId,
      articleId,
      quizId,
      openChampion: (id) => {
        setChampionId(id);
        go("guide");
      },
      openItem: (id) => {
        setItemId(id);
        setTab("items");
      },
      openArticle: (id) => {
        setArticleId(id);
        go("learn");
      },
      openQuiz: (id) => {
        setQuizId(id);
        go("quiz");
      },
    }),
    [tab, go, championId, itemId, articleId, quizId],
  );

  const activeMenu = tab === "guide" ? "champions" : tab;
  const placeholder = PLACEHOLDERS[tab];

  return (
    <NavContext.Provider value={nav}>
      <div className="app">
        <aside className="sidebar">
          <div className="brand">lolstats</div>
          <nav>
            {MENU.map((m) => (
              <button key={m.tab} className={`menu-item ${activeMenu === m.tab ? "on" : ""}`} onClick={() => {
                  // The sidebar always opens the overview of Learn and Quiz.
                  if (m.tab === "learn") setArticleId(null);
                  if (m.tab === "quiz") setQuizId(null);
                  go(m.tab);
                }}
              >
                <span className="menu-icon">{m.icon}</span>
                {m.label}
              </button>
            ))}
          </nav>
          <div className="sidebar-foot muted small">
            Патч {version}
            {offline && <div className="offline">офлайн</div>}
          </div>
        </aside>
        <main className="main" ref={mainRef}>
          {tab === "home" && <Home />}
          {tab === "champions" && <Champions />}
          {tab === "guide" && <ChampionGuide key={championId ?? ""} />}
          {tab === "items" && <Items />}
          {tab === "learn" && <Learn key={articleId ?? ""} />}
          {tab === "quiz" && <Quiz key={quizId ?? ""} />}
          {placeholder && <Placeholder title={placeholder[0]} text={placeholder[1]} />}
        </main>
      </div>
    </NavContext.Provider>
  );
}

export default function App() {
  return (
    <DataProvider>
      <Shell />
    </DataProvider>
  );
}
