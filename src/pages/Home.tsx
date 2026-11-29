import { useGameData } from "../lib/data";
import { useNav } from "../lib/nav";
import { useFavorites, usePlanProgress } from "../lib/storage";
import { PLAN_STEP_COUNT } from "../data/learn/plan";
import { ChampionIcon } from "../components/Icons";
import { hasHandGuide } from "../data/champions";

// Champions from the beginner pool in PLAN.md.
const BEGINNER_POOL = ["Garen", "Malphite", "Darius", "Warwick", "Amumu", "MasterYi", "Annie", "Lux", "Malzahar", "MissFortune", "Ashe", "Caitlyn", "Leona", "Soraka", "Morgana"];

function ChampRow({ ids }: { ids: string[] }) {
  const { champions } = useGameData();
  const nav = useNav();
  return (
    <div className="pool">
      {ids
        .filter((id) => champions[id])
        .map((id) => (
          <button key={id} className="champ-card small" onClick={() => nav.openChampion(id)}>
            <div className="champ-card-img">
              <ChampionIcon champ={champions[id]} size={56} />
              {hasHandGuide(id) && <span className="badge-guide">✎</span>}
            </div>
            <span className="champ-card-name">{champions[id].name}</span>
          </button>
        ))}
    </div>
  );
}

export default function Home() {
  const { version, offline } = useGameData();
  const nav = useNav();
  const { favorites } = useFavorites();
  const plan = usePlanProgress();
  return (
    <div className="page">
      <header className="page-head">
        <h1>Привет! Давай учиться играть в League of Legends</h1>
        <p className="muted">
          Патч {version}
          {offline && " (без интернета, используются сохранённые данные)"}
        </p>
      </header>

      <div className="card">
        <h3>План обучения</h3>
        <div className="progress">
          <div className="progress-bar" style={{ width: `${(plan.count / PLAN_STEP_COUNT) * 100}%` }} />
        </div>
        <p className="muted small">
          Выполнено {plan.count} из {PLAN_STEP_COUNT} шагов.{" "}
          <button className="link" onClick={() => nav.go("learn")}>
            {plan.count ? "Продолжить →" : "Начать →"}
          </button>
        </p>
      </div>

      <div className="card">
        <h3>Мои чемпионы</h3>
        {favorites.length ? (
          <ChampRow ids={favorites} />
        ) : (
          <p className="muted">
            Пока пусто. Открой гайд чемпиона и нажми ☆ рядом с его именем, чтобы он появился здесь.
          </p>
        )}
      </div>

      <div className="card">
        <h3>С чего начать</h3>
        <p>
          Выбери одного-двух простых чемпионов и играй только ими первые игры. Так ты быстрее выучишь их умения и
          поймёшь, что происходит в игре. Для этих чемпионов есть подробные ручные гайды:
        </p>
        <ChampRow ids={BEGINNER_POOL} />
      </div>

      <div className="home-links">
        <button className="card link-card" onClick={() => nav.go("learn")}>
          <h3>Обучение</h3>
          <p className="muted">План обучения и гайды по основам: карта, роли, фарм, обзор, объекты.</p>
        </button>
        <button className="card link-card" onClick={() => nav.go("quiz")}>
          <h3>Квизы</h3>
          <p className="muted">Проверь себя: умения, клавиши, цены предметов, сборка против врагов.</p>
        </button>
        <button className="card link-card" onClick={() => nav.go("champions")}>
          <h3>Чемпионы</h3>
          <p className="muted">Гайд по каждому чемпиону: как играть, сборка, руны, порядок умений.</p>
        </button>
        <button className="card link-card" onClick={() => nav.go("items")}>
          <h3>Предметы</h3>
          <p className="muted">Что делает каждый предмет и из чего он собирается.</p>
        </button>
      </div>
    </div>
  );
}
