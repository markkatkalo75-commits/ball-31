import { useState } from "react";
import { loadVariant, saveVariant } from "../build/Builder.jsx";

const tg = window.Telegram?.WebApp;
const BASE = import.meta.env.BASE_URL;
export const DEMO_KEY = "oge_demo_variant";
const PART1 = [1, ...Array.from({ length: 14 }, (_, i) => i + 6)]; // 1, 6…19
const ALL = [...PART1, 20, 21, 22, 23, 24, 25];

const DEMOS = [
  {
    id: "demo2027",
    year: 2027,
    title: "Демоверсия ОГЭ-2027",
    note: "Актуальная. По математике изменений по сравнению с 2026 годом нет.",
    docs: [
      { title: "Демоверсия с ответами и критериями", file: "OGE-2027_matematika_demoversiya.pdf" },
      { title: "Спецификация: что проверяет каждое задание", file: "OGE-2027_matematika_specifikaciya.pdf" },
      { title: "Кодификатор: темы и умения", file: "OGE-2027_matematika_kodifikator.pdf" },
    ],
  },
];

const RUNS = [
  { id: "exam", title: "Как на экзамене", about: "25 заданий, таймер 3 ч 55 мин, в конце — баллы и отметка.", nums: ALL, minutes: 235 },
  { id: "free", title: "Без таймера", about: "Все 25 заданий в своём темпе, с проверкой ответов.", nums: ALL, minutes: 0 },
  { id: "p1", title: "Только часть 1", about: "Задания 1–19, таймер 90 минут.", nums: PART1, minutes: 90 },
];

async function buildDemo(demo, run) {
  const files = await Promise.all(run.nums.map((n) => fetch(`${BASE}bank/n/${n}.json`).then((r) => r.json())));
  const contexts = {};
  const tasks = files.flatMap((d) => {
    const own = d.tasks.filter((t) => t.id.startsWith(demo.id + "-"));
    own.forEach((t) => { if (t.ctx) contexts[t.ctx] = d.contexts[t.ctx]; });
    return own;
  });
  tasks.forEach((t) => { if (t.num === 1) t.slot = Number(t.id.split("-").pop()); });
  return {
    id: Date.now(),
    title: `${demo.title}${run.id === "p1" ? ", часть 1" : ""}`,
    mode: "demo",
    scoring: run.id !== "p1",
    minutes: run.minutes,
    started: Date.now(),
    tasks,
    contexts,
    marks: {},
    finished: false,
  };
}

function openDoc(file) {
  const url = new URL(`${BASE}docs/${file}`, location.href).href;
  if (tg?.openLink) tg.openLink(url);
  else window.open(url, "_blank");
}

export function DemoHome({ go }) {
  const [busy, setBusy] = useState(null);
  const current = loadVariant(DEMO_KEY);

  async function start(demo, run) {
    setBusy(run.id);
    tg?.HapticFeedback?.impactOccurred?.("medium");
    saveVariant(await buildDemo(demo, run), DEMO_KEY);
    setBusy(null);
    go("run");
  }

  return (
    <main className="page">
      <h1 className="h1">Демоверсии</h1>
      <p className="lead">Официальный вариант ФИПИ: такой же по структуре, как на настоящем ОГЭ. Реши его как на экзамене и узнай свою примерную отметку.</p>

      {current && !current.finished && (
        <button className="resume" onClick={() => go("run")}>
          <span className="resume-title">Продолжить: {current.title}</span>
          <span className="resume-meta">{Object.keys(current.marks).length} из {current.tasks.length} отмечено</span>
        </button>
      )}

      {DEMOS.map((demo) => (
        <section key={demo.id} className="demo">
          <div className="demo-head">
            <span className="demo-year">{demo.year}</span>
            <div>
              <h2 className="demo-title">{demo.title}</h2>
              <p className="demo-note">{demo.note}</p>
            </div>
          </div>
          <ul className="demo-facts">
            <li><b>25</b> заданий</li>
            <li><b>31</b> балл максимум</li>
            <li><b>3 ч 55 мин</b> на экзамен</li>
          </ul>

          <p className="form-label">Решить</p>
          <div className="demo-runs">
            {RUNS.map((run) => (
              <button key={run.id} className={"demo-run" + (run.id === "exam" ? " is-main" : "")} disabled={!!busy} onClick={() => start(demo, run)}>
                <span className="demo-run-title">{busy === run.id ? "Готовлю…" : run.title}</span>
                <span className="demo-run-about">{run.about}</span>
              </button>
            ))}
          </div>

          <p className="form-label">Документы ФИПИ</p>
          <ul className="demo-docs">
            {demo.docs.map((d) => (
              <li key={d.file}>
                <button className="demo-doc" onClick={() => openDoc(d.file)}>
                  <span className="demo-doc-ico" aria-hidden="true">PDF</span>
                  <span>{d.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section className="demo-scale">
        <h2 className="demo-title">Как баллы переводятся в отметку</h2>
        <ul className="scale">
          <li><b>0–7</b><span>«2»</span></li>
          <li><b>8–14</b><span>«3»</span></li>
          <li><b>15–21</b><span>«4»</span></li>
          <li><b>22–31</b><span>«5»</span></li>
        </ul>
        <p className="form-hint">Задания 1–19 стоят по 1 баллу, 20–25 — по 2. Это шкала, которую рекомендует ФИПИ; регион может её немного менять. Для «3» и выше нужно также набрать хотя бы 2 балла за геометрию (задания 15–19 и 23–25).</p>
      </section>
    </main>
  );
}
