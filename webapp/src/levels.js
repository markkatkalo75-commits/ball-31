// 5 уровней подготовки. Цели по баллам — по методичке ФИПИ 2026.
export const LEVELS = [
  { id: 1, title: "Начинаю с нуля", about: "Путаюсь в дробях и процентах, задачи 1–5 пугают.", goal: "Цель: уверенная «3», 8+ баллов" },
  { id: 2, title: "Знаю основы", about: "Решаю простые задачи первой части, но часто ошибаюсь.", goal: "Цель: «3» с запасом, 10–14 баллов" },
  { id: 3, title: "Крепкая тройка", about: "Первая часть почти получается, геометрия хромает.", goal: "Цель: «4», 15–21 балл" },
  { id: 4, title: "Хорошист", about: "Первая часть без ошибок, берусь за 20–21 задания.", goal: "Цель: «5», от 22 баллов" },
  { id: 5, title: "Иду на максимум", about: "Решаю вторую часть, хочу добить 22–25 задания.", goal: "Цель: 31 из 31" },
];

const KEY = "oge_level";
const cloud = () => window.Telegram?.WebApp?.CloudStorage;

export function loadLevel() {
  return new Promise((resolve) => {
    const local = Number(localStorage.getItem(KEY)) || null;
    const cs = cloud();
    if (!cs?.getItem) return resolve(local);
    try {
      cs.getItem(KEY, (err, v) => resolve(err ? local : Number(v) || local));
    } catch {
      resolve(local);
    }
  });
}

export function saveLevel(id) {
  localStorage.setItem(KEY, String(id));
  try { cloud()?.setItem?.(KEY, String(id)); } catch { /* вне Telegram */ }
}
