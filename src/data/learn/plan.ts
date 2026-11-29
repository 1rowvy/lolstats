// Learning plan: ordered steps with checkboxes. Progress is stored in localStorage by step id,
// so keep ids stable when editing texts.

export type PlanAction =
  | { kind: "article"; id: string }
  | { kind: "champions" }
  | { kind: "favorites" }
  | { kind: "quiz"; id: string }
  | { kind: "items" };

export interface PlanStep {
  id: string;
  title: string;
  text: string;
  action?: PlanAction;
}

export interface PlanStage {
  title: string;
  steps: PlanStep[];
}

export const LEARNING_PLAN: PlanStage[] = [
  {
    title: "1. Основы",
    steps: [
      { id: "read-basics", title: "Узнай цель игры", text: "Как выиграть матч и как устроена карта.", action: { kind: "article", id: "basics" } },
      { id: "read-roles", title: "Выбери роль", text: "Прочитай про роли и выбери одну, которая нравится.", action: { kind: "article", id: "roles" } },
      { id: "tutorial", title: "Пройди обучение в клиенте", text: "В клиенте LoL есть встроенное обучение. Оно знакомит с управлением." },
      { id: "read-glossary", title: "Загляни в словарь", text: "Слова, которые пишут в чате: ганк, вард, фарм.", action: { kind: "article", id: "glossary" } },
    ],
  },
  {
    title: "2. Твой чемпион",
    steps: [
      {
        id: "pick-champion",
        title: "Выбери одного-двух чемпионов",
        text: "Возьми простого чемпиона для своей роли (с пометкой ✎ — для них есть ручной гайд) и добавь в избранное ☆.",
        action: { kind: "champions" },
      },
      { id: "read-guide", title: "Прочитай гайд", text: "План игры, комбо и сборка твоего чемпиона.", action: { kind: "favorites" } },
      { id: "quiz-keys", title: "Выучи клавиши", text: "Квиз «Какая клавиша?»: запомни, что на Q, W, E и R.", action: { kind: "quiz", id: "key" } },
      { id: "practice-tool", title: "Тренировочный режим", text: "Зайди в тренировочный режим и попробуй комбо из гайда на манекене." },
    ],
  },
  {
    title: "3. Линия",
    steps: [
      { id: "read-farming", title: "Научись добивать миньонов", text: "Последний удар даёт золото. Цель: 50 миньонов к 10-й минуте.", action: { kind: "article", id: "farming" } },
      { id: "read-shop", title: "Разберись с магазином", text: "Что покупать и когда возвращаться на базу.", action: { kind: "article", id: "shop" } },
      { id: "read-spells", title: "Заклинания и руны", text: "Что выбрать перед игрой и зачем.", action: { kind: "article", id: "spells-runes" } },
      { id: "play-bots", title: "Сыграй против ботов", text: "Несколько игр против компьютера: просто фарми и следи за CS." },
    ],
  },
  {
    title: "4. Карта",
    steps: [
      { id: "read-vision", title: "Обзор", text: "Как ставить тотемы и почему без них опасно.", action: { kind: "article", id: "vision" } },
      { id: "read-objectives", title: "Объекты", text: "Башни, драконы, Барон: за что сражаться.", action: { kind: "article", id: "objectives" } },
      { id: "minimap", title: "Смотри на мини-карту", text: "В следующей игре смотри на мини-карту каждые несколько секунд." },
    ],
  },
  {
    title: "5. Дальше",
    steps: [
      { id: "read-mistakes", title: "Частые ошибки", text: "Чего избегать в первых играх.", action: { kind: "article", id: "mistakes" } },
      { id: "quiz-counter", title: "Сборка против врагов", text: "Квиз «Что собрать против этих врагов?».", action: { kind: "quiz", id: "counter" } },
      { id: "quiz-items", title: "Цены предметов", text: "Квиз «Сколько стоит предмет?»: помогает планировать покупки.", action: { kind: "quiz", id: "price" } },
      { id: "play-normal", title: "Сыграй обычную игру", text: "Против людей, в обычном режиме (не рейтинговом)." },
    ],
  },
];

export const PLAN_STEP_COUNT = LEARNING_PLAN.reduce((n, s) => n + s.steps.length, 0);
