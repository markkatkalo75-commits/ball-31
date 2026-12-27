import { useEffect, useState } from "react";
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

export const varKey = (n) => `oge_var_${n}`;
const PLOTS = { tires: "Шины", map: "Карта и маршруты", plot: "Участок", paper: "Бумага", flat: "Квартира", stove: "Печь для бани", tariffs: "Тарифы", greenhouse: "Теплица", osago: "ОСАГО" };

async function buildBankVariant(v) {
  const nums = [...new Set(v.tasks.map((t) => t.num))];
  const files = Object.fromEntries(await Promise.all(nums.map(async (n) => [n, await fetch(`${BASE}bank/n/${n}.json`).then((r) => r.json())])));
  const tasks = v.tasks.map((ref) => ({ ...files[ref.num].tasks.find((t) => t.id === ref.id), ...(ref.slot ? { slot: ref.slot } : {}) }));
  return {
    id: Date.now(),
    title: `Вариант ${v.n}`,
    mode: "bank",
    scoring: true,
    minutes: 0,
    started: Date.now(),
    tasks,
    contexts: { [v.ctx]: files[1].contexts[v.ctx] },
    marks: {},
    finished: false,
  };
}

function variantState(n) {
  const v = loadVariant(varKey(n));
  if (!v) return { status: "new" };
  const points = v.tasks.reduce((s, t) => s + (v.marks[t.id] ? (t.num >= 20 ? 2 : 1) : 0), 0);
  return { status: v.finished ? "done" : "going", points, marked: Object.keys(v.marks).length, total: v.tasks.length };
}

function BankVariants({ go }) {
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetch(`${BASE}bank/variants.json`).then((r) => r.json()).then((d) => setList(d.variants)); }, []);
  if (!list) return <p className="form-hint">Загружаю варианты…</p>;

  async function start(v, minutes) {
    setBusy(true);
    tg?.HapticFeedback?.impactOccurred?.("medium");
    const run = await buildBankVariant(v);
    run.minutes = minutes;
    saveVariant(run, varKey(v.n));
    setBusy(false);
    go("v" + v.n);
  }

  const sel = list.find((v) => v.n === open);
  const st = sel && variantState(sel.n);
  return (
    <section className="variants">
      <h2 className="demo-title">{list.length} тренировочных вариантов</h2>
      <p className="demo-note">Собраны из открытого банка ФИПИ по структуре демоверсии 2027: задания 1–5 на одном сюжете и задания 6–25. Задания в вариантах не повторяются.</p>
      <ul className="var-grid">
        {list.map((v) => {
          const s = variantState(v.n);
          return (
            <li key={v.n}>
              <button className={`var-tile is-${s.status}` + (open === v.n ? " is-open" : "")} onClick={() => { tg?.HapticFeedback?.selectionChanged?.(); setOpen(open === v.n ? null : v.n); }}>
                <span className="var-n">{v.n}</span>
                <span className="var-meta">{s.status === "done" ? `${s.points} б.` : s.status === "going" ? `${s.marked}/${s.total}` : ""}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {sel && (
        <div className="var-panel">
          <p className="var-panel-title">Вариант {sel.n}</p>
          <p className="demo-note">Сюжет заданий 1–5: {PLOTS[sel.plot] || "практическая задача"}.{" "}
            {st.status === "done" && `Решён: ${st.points} из 31 балла.`}
            {st.status === "going" && `Начат: отмечено ${st.marked} из ${st.total}.`}
          </p>
          <div className="demo-runs">
            {st.status === "going" && (
              <button className="demo-run is-main" onClick={() => go("v" + sel.n)}>
                <span className="demo-run-title">Продолжить</span>
              </button>
            )}
            {st.status === "done" && (
              <button className="demo-run" onClick={() => go("v" + sel.n)}>
                <span className="demo-run-title">Посмотреть итоги</span>
              </button>
            )}
            <button className={"demo-run" + (st.status === "new" ? " is-main" : "")} disabled={busy} onClick={() => start(sel, 235)}>
              <span className="demo-run-title">{busy ? "Готовлю…" : st.status === "new" ? "Решать как на экзамене" : "Начать заново на время"}</span>
              <span className="demo-run-about">Таймер 3 ч 55 мин, в конце баллы и отметка.</span>
            </button>
            <button className="demo-run" disabled={busy} onClick={() => start(sel, 0)}>
              <span className="demo-run-title">{st.status === "new" ? "Без таймера" : "Начать заново без таймера"}</span>
            </button>
          </div>
          <p className="form-hint">У заданий из банка ФИПИ нет опубликованных ответов. Отмечай решённые сам или нажми «Решить и проверить с ИИ-учителем».</p>
        </div>
      )}
    </section>
  );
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
      <h1 className="h1">Демоверсии и варианты</h1>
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

      <BankVariants go={go} />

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
