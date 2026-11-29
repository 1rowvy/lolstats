import { useGameData } from "../lib/data";
import { useNav } from "../lib/nav";
import { ChampionIcon } from "../components/Icons";

// Champions from the beginner pool in PLAN.md.
const BEGINNER_POOL = ["Garen", "Malphite", "Darius", "Warwick", "Amumu", "MasterYi", "Annie", "Lux", "Malzahar", "MissFortune", "Ashe", "Caitlyn", "Leona", "Soraka", "Morgana"];

export default function Home() {
  const { champions, version, offline } = useGameData();
  const nav = useNav();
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
        <h3>С чего начать</h3>
        <p>
          Выбери одного-двух простых чемпионов и играй только ими первые игры. Так ты быстрее выучишь их умения и
          поймёшь, что происходит в игре. Вот хороший пул для новичка:
        </p>
        <div className="pool">
          {BEGINNER_POOL.filter((id) => champions[id]).map((id) => (
            <button key={id} className="champ-card small" onClick={() => nav.openChampion(id)}>
              <ChampionIcon champ={champions[id]} size={56} />
              <span className="champ-card-name">{champions[id].name}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="home-links">
        <button className="card link-card" onClick={() => nav.go("champions")}>
          <h3>Чемпионы</h3>
          <p className="muted">Гайд по каждому чемпиону: сборка, руны, порядок умений.</p>
        </button>
        <button className="card link-card" onClick={() => nav.go("items")}>
          <h3>Предметы</h3>
          <p className="muted">Что делает каждый предмет и из чего он собирается.</p>
        </button>
      </div>
    </div>
  );
}
