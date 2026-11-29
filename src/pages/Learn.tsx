// Learning tab: the learning plan with checkboxes, general beginner guides and the slang glossary.

import { useMemo, useState } from "react";
import { useNav } from "../lib/nav";
import { useFavorites, usePlanProgress } from "../lib/storage";
import { ARTICLES, type Article } from "../data/learn/articles";
import { GLOSSARY } from "../data/learn/glossary";
import { LEARNING_PLAN, PLAN_STEP_COUNT, type PlanAction } from "../data/learn/plan";

function ActionButton({ action, onArticle }: { action: PlanAction; onArticle: (id: string) => void }) {
  const nav = useNav();
  const { favorites } = useFavorites();
  switch (action.kind) {
    case "article": {
      const title = action.id === "glossary" ? "Словарь" : ARTICLES.find((a) => a.id === action.id)?.title;
      return (
        <button className="link" onClick={() => onArticle(action.id)}>
          Читать: {title} →
        </button>
      );
    }
    case "champions":
      return (
        <button className="link" onClick={() => nav.go("champions")}>
          К чемпионам →
        </button>
      );
    case "favorites":
      return favorites.length ? (
        <button className="link" onClick={() => nav.openChampion(favorites[0])}>
          Открыть гайд →
        </button>
      ) : (
        <button className="link" onClick={() => nav.go("champions")}>
          Сначала выбери чемпиона →
        </button>
      );
    case "quiz":
      return (
        <button className="link" onClick={() => nav.openQuiz(action.id)}>
          Пройти квиз →
        </button>
      );
    case "items":
      return (
        <button className="link" onClick={() => nav.go("items")}>
          К предметам →
        </button>
      );
  }
}

function Plan({ onArticle }: { onArticle: (id: string) => void }) {
  const { done, toggle, count } = usePlanProgress();
  return (
    <div className="card">
      <h3>План обучения</h3>
      <div className="progress" title={`${count} из ${PLAN_STEP_COUNT}`}>
        <div className="progress-bar" style={{ width: `${(count / PLAN_STEP_COUNT) * 100}%` }} />
      </div>
      <p className="muted small">
        Выполнено {count} из {PLAN_STEP_COUNT}. Отмечай шаги галочкой, прогресс сохраняется на этом компьютере.
      </p>
      {LEARNING_PLAN.map((stage) => (
        <section key={stage.title} className="plan-stage">
          <h4>{stage.title}</h4>
          <ul className="plan-steps">
            {stage.steps.map((s) => {
              const isDone = done.includes(s.id);
              return (
                <li key={s.id} className={isDone ? "done" : ""}>
                  <input type="checkbox" checked={isDone} onChange={() => toggle(s.id)} aria-label={s.title} />
                  <div>
                    <div className="pick-name">{s.title}</div>
                    <div className="pick-reason">{s.text}</div>
                    {s.action && <ActionButton action={s.action} onArticle={onArticle} />}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ArticleView({ article }: { article: Article }) {
  return (
    <div className="card article">
      <h2>{article.title}</h2>
      {article.sections.map((s, i) => (
        <section key={i}>
          {s.heading && <h3>{s.heading}</h3>}
          {s.text?.map((t) => (
            <p key={t}>{t}</p>
          ))}
          {s.list && (
            <ul className="tips">
              {s.list.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

function Glossary() {
  const [query, setQuery] = useState("");
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...GLOSSARY].sort((a, b) => a.term.localeCompare(b.term, "ru"));
    if (!q) return sorted;
    return sorted.filter((e) => `${e.term} ${e.aka ?? ""} ${e.meaning}`.toLowerCase().includes(q));
  }, [query]);
  return (
    <div className="card article">
      <h2>Словарь сленга</h2>
      <p className="muted">Слова, которые часто пишут в чате и в гайдах.</p>
      <input className="search" type="search" placeholder="Найти слово…" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
      <dl className="glossary">
        {list.map((e) => (
          <div key={e.term}>
            <dt>
              {e.term}
              {e.aka && <span className="muted small"> ({e.aka})</span>}
            </dt>
            <dd>{e.meaning}</dd>
          </div>
        ))}
      </dl>
      {list.length === 0 && <p className="muted">Ничего не нашлось.</p>}
    </div>
  );
}

export default function Learn() {
  const nav = useNav();
  const [articleId, setArticleId] = useState<string | null>(nav.articleId);
  const article = ARTICLES.find((a) => a.id === articleId);
  const open = (id: string | null) => {
    setArticleId(id);
    document.querySelector(".main")?.scrollTo(0, 0);
  };

  if (articleId === "glossary" || article) {
    return (
      <div className="page">
        <button className="link back" onClick={() => open(null)}>
          ← к обучению
        </button>
        <div className="learn-layout">
          {article ? <ArticleView article={article} /> : <Glossary />}
          <nav className="article-nav">
            {ARTICLES.map((a) => (
              <button key={a.id} className={`menu-item ${a.id === articleId ? "on" : ""}`} onClick={() => open(a.id)}>
                {a.title}
              </button>
            ))}
            <button className={`menu-item ${articleId === "glossary" ? "on" : ""}`} onClick={() => open("glossary")}>
              Словарь сленга
            </button>
          </nav>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Обучение</h1>
        <p className="muted">Иди по плану шаг за шагом или читай гайды в любом порядке.</p>
      </header>
      <div className="guide-cols">
        <Plan onArticle={open} />
        <div className="col">
          <div className="card">
            <h3>Гайды для новичка</h3>
            <ul className="article-list">
              {ARTICLES.map((a) => (
                <li key={a.id}>
                  <button className="link-row" onClick={() => open(a.id)}>
                    <span className="pick-name">{a.title}</span>
                    <span className="muted small">{a.short}</span>
                  </button>
                </li>
              ))}
              <li>
                <button className="link-row" onClick={() => open("glossary")}>
                  <span className="pick-name">Словарь сленга</span>
                  <span className="muted small">Ганк, вард, фарм, кайт и другие слова из чата.</span>
                </button>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
