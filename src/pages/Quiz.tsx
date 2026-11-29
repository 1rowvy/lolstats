// Quizzes: pick one, answer questions, keep a streak. The best streak is saved per quiz.

import { useCallback, useState } from "react";
import { useGameData } from "../lib/data";
import { championSplash, passiveIcon, spellIcon } from "../lib/ddragon";
import { useNav } from "../lib/nav";
import { makeQuestion, QUIZZES, type Question, type QuizId, type Visual } from "../lib/quiz";
import { useQuizRecords } from "../lib/storage";
import { ChampionIcon, ItemIcon } from "../components/Icons";

function VisualView({ v }: { v: Visual }) {
  const { version } = useGameData();
  switch (v.kind) {
    case "spell": {
      const src = v.index < 0 ? passiveIcon(version, v.champ) : spellIcon(version, v.champ.spells[v.index]);
      return (
        <div className="quiz-visual">
          {v.showChampion && <ChampionIcon champ={v.champ} size={64} />}
          <img className="quiz-spell" src={src} alt="" width={80} height={80} />
        </div>
      );
    }
    case "splash":
      return (
        <div
          className="quiz-splash"
          style={{ backgroundImage: `url(${championSplash(v.champ)})`, backgroundPosition: `${v.x}% ${v.y}%` }}
          role="img"
          aria-label="Часть картинки чемпиона"
        />
      );
    case "item":
      return (
        <div className="quiz-visual">
          <ItemIcon id={v.id} size={72} clickable={false} />
        </div>
      );
    case "team":
      return (
        <div className="quiz-team">
          <div>
            <div className="muted small">Ты</div>
            <ChampionIcon champ={v.me} size={56} />
          </div>
          <div>
            <div className="muted small">Враги</div>
            <div className="icon-row">
              {v.enemies.map((c) => (
                <div key={c.id} className="quiz-enemy">
                  <ChampionIcon champ={c} size={56} />
                  <span className="small">{c.name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
  }
}

function QuizRun({ id, onExit }: { id: QuizId; onExit: () => void }) {
  const data = useGameData();
  const [records, setRecords] = useQuizRecords();
  const record = records[id] ?? { best: 0, played: 0, correct: 0 };
  const [question, setQuestion] = useState<Question>(() => makeQuestion(id, data));
  const [chosen, setChosen] = useState<string | null>(null);
  const [streak, setStreak] = useState(0);
  const [beatRecord, setBeatRecord] = useState(false);
  const meta = QUIZZES.find((q) => q.id === id)!;

  const answer = (optionId: string) => {
    if (chosen) return;
    setChosen(optionId);
    const ok = optionId === question.answer;
    const nextStreak = ok ? streak + 1 : 0;
    setStreak(nextStreak);
    setBeatRecord(ok && nextStreak > record.best && nextStreak > 1);
    setRecords((prev) => {
      const r = prev[id] ?? { best: 0, played: 0, correct: 0 };
      return { ...prev, [id]: { best: Math.max(r.best, nextStreak), played: r.played + 1, correct: r.correct + (ok ? 1 : 0) } };
    });
  };

  const next = useCallback(() => {
    setQuestion(makeQuestion(id, data));
    setChosen(null);
  }, [id, data]);

  const ok = chosen === question.answer;

  return (
    <div className="page">
      <button className="link back" onClick={onExit}>
        ← все квизы
      </button>
      <header className="page-head quiz-head">
        <h1>{meta.title}</h1>
        <div className="quiz-score">
          <span>
            Серия: <b>{streak}</b>
          </span>
          <span>
            Рекорд: <b>{record.best}</b>
          </span>
        </div>
      </header>
      <div className="card quiz-card">
        <h3>{question.prompt}</h3>
        <VisualView v={question.visual} />
        <div className={`quiz-options ${question.options.some((o) => o.item || o.champ) ? "rich" : ""}`}>
          {question.options.map((o) => {
            const state = chosen ? (o.id === question.answer ? "right" : o.id === chosen ? "wrong" : "") : "";
            return (
              <button key={o.id} className={`quiz-option ${state}`} onClick={() => answer(o.id)} disabled={!!chosen}>
                {o.item && <ItemIcon id={o.item} size={36} clickable={false} />}
                {o.champ && id !== "ability" && id !== "champion" ? <ChampionIcon champ={o.champ} size={36} /> : null}
                <span>{o.label}</span>
              </button>
            );
          })}
        </div>
        {chosen && (
          <div className={`quiz-result ${ok ? "right" : "wrong"}`}>
            <b>{ok ? (beatRecord ? "Верно! Новый рекорд!" : "Верно!") : "Неверно."}</b> {question.explain}
            <div>
              <button className="primary" onClick={next} autoFocus>
                Следующий вопрос →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Quiz() {
  const nav = useNav();
  const [records] = useQuizRecords();
  const [active, setActive] = useState<QuizId | null>((nav.quizId as QuizId) ?? null);

  if (active && QUIZZES.some((q) => q.id === active)) return <QuizRun id={active} onExit={() => setActive(null)} />;

  return (
    <div className="page">
      <header className="page-head">
        <h1>Квизы</h1>
        <p className="muted">Проверь себя. Отвечай правильно подряд, чтобы набрать серию. Лучшая серия сохраняется.</p>
      </header>
      <div className="quiz-grid">
        {QUIZZES.map((q) => {
          const r = records[q.id];
          return (
            <button key={q.id} className="card link-card" onClick={() => setActive(q.id)}>
              <h3>{q.title}</h3>
              <p className="muted">{q.text}</p>
              <p className="small">
                {r ? (
                  <>
                    Рекорд серии: <b className="gold">{r.best}</b> · верно {r.correct} из {r.played}
                  </>
                ) : (
                  <span className="muted">Ещё не пройден</span>
                )}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
