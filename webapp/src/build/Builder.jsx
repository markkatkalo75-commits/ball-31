import { Fragment, useEffect, useMemo, useState } from "react";
import { BLOCKS, NUMBERS, LEVEL_NAMES } from "../bank/catalog.js";
import { IMG, TaskCard, useSolved } from "../bank/Bank.jsx";

const tg = window.Telegram?.WebApp;
const DATA = import.meta.env.BASE_URL + "bank/";
const VARIANT_KEY = "oge_variant";
const ALL_NUMS = BLOCKS.flatMap((b) => b.nums); // 1 (=1–5), 6…25
const numLabel = (n) => (n === 1 ? "1–5" : String(n));

// Какие номера брать в вариант «под мой уровень»
const LEVEL_PLAN = {
  1: { nums: [1, 6, 7, 8, 9, 10, 12, 15, 17, 18], note: "Самые надёжные задания первой части, чтобы уверенно набрать 8+ баллов." },
  2: { nums: [1, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19], note: "Вся первая часть: тренируем скорость и аккуратность." },
  3: { nums: [1, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21], note: "Первая часть и первые задания второй части: путь к «4»." },
  4: { nums: [1, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24], note: "Почти полный вариант без самой сложной задачи 25." },
  5: { nums: ALL_NUMS, note: "Полный вариант: идём на 31 из 31." },
};

/* ---------- данные ---------- */
const cache = {};
async function loadNums(nums) {
  await Promise.all(nums.map(async (n) => {
    if (!cache[n]) cache[n] = await fetch(`${DATA}n/${n}.json`).then((r) => r.json());
  }));
  return cache;
}
const rnd = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => arr.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

// Свежие задания вперёд: сначала нерешённые, потом остальные
function pickFresh(list, k, solved) {
  const fresh = shuffle(list.filter((t) => !solved.has(t.id)));
  const old = shuffle(list.filter((t) => solved.has(t.id)));
  return [...fresh, ...old].slice(0, k);
}

// Задания 1–5: один сюжет, по одному заданию на каждую из пяти позиций
function pickPractice(d, solved) {
  const groups = {};
  d.tasks.forEach((t) => { if (t.ctx) (groups[t.ctx] ??= []).push(t); });
  const ids = Object.keys(groups).filter((c) => groups[c].length >= 5);
  const fresh = ids.filter((c) => groups[c].some((t) => !solved.has(t.id)));
  const ctx = rnd(fresh.length ? fresh : ids);
  const g = groups[ctx];
  // в банке варианты одной позиции идут подряд: делим группу на 5 частей и берём по одному
  const out = [];
  for (let s = 0; s < 5; s++) {
    const part = g.slice(Math.floor((s * g.length) / 5), Math.floor(((s + 1) * g.length) / 5));
    out.push({ ...(pickFresh(part, 1, solved)[0] || part[0]), slot: s + 1 });
  }
  return { tasks: out, contexts: { [ctx]: d.contexts[ctx] } };
}

async function buildVariant(cfg, solved) {
  const db = await loadNums(cfg.nums);
  let tasks = [];
  const contexts = {};
  for (const n of cfg.nums) {
    const d = db[n];
    if (n === 1 && cfg.mode !== "one" && !cfg.counts) {
      const p = pickPractice(d, solved);
      tasks.push(...p.tasks);
      Object.assign(contexts, p.contexts);
      continue;
    }
    const type = cfg.types ? cfg.types[n] : cfg.type;
    const pool = type && type !== "all" ? d.tasks.filter((t) => t.type === type) : d.tasks;
    const k = cfg.counts ? cfg.counts[n] : cfg.mode === "one" ? cfg.count : cfg.mode === "ladder" ? cfg.perNum : 1;
    const picked = pickFresh(pool, k, solved);
    picked.forEach((t) => { if (t.ctx) contexts[t.ctx] = d.contexts[t.ctx]; });
    tasks.push(...picked);
  }
  if (cfg.shuffle) tasks = shuffle(tasks);
  return {
    id: Date.now(),
    title: cfg.title,
    mode: cfg.mode,
    minutes: cfg.minutes || 0,
    started: Date.now(),
    tasks,
    contexts,
    marks: {},
    finished: false,
  };
}

export const loadVariant = (key = VARIANT_KEY) => JSON.parse(localStorage.getItem(key) || "null");
export const saveVariant = (v, key = VARIANT_KEY) => localStorage.setItem(key, JSON.stringify(v));

/* ---------- экран сборки ---------- */
export function Builder({ level, go }) {
  const [mode, setMode] = useState("custom");
  const [busy, setBusy] = useState(false);
  const [solved] = useSolved();
  const current = loadVariant();

  async function start(cfg) {
    setBusy(true);
    tg?.HapticFeedback?.impactOccurred?.("medium");
    const v = await buildVariant(cfg, solved);
    saveVariant(v);
    setBusy(false);
    go("run");
  }

  return (
    <main className="page">
      <h1 className="h1">Собрать вариант</h1>
      <p className="lead">Подбираю задания из банка ФИПИ: сначала те, что ты ещё не решал. Выбери, как тренироваться.</p>

      {current && !current.finished && (
        <button className="resume" onClick={() => go("run")}>
          <span className="resume-title">Продолжить: {current.title}</span>
          <span className="resume-meta">{Object.keys(current.marks).length} из {current.tasks.length} отмечено</span>
        </button>
      )}

      <div className="modes" role="tablist">
        {[
          ["custom", "Свой набор из любых заданий"],
          ["full", "Полный вариант"],
          ["level", "Под мой уровень"],
          ["one", "Один номер"],
          ["ladder", "По нарастающей"],
        ].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={mode === k} className={"mode" + (mode === k ? " is-on" : "") + (k === "custom" ? " mode-wide" : "")} onClick={() => setMode(k)}>{l}</button>
        ))}
      </div>

      {mode === "custom" && <CustomForm busy={busy} onStart={start} />}
      {mode === "full" && <FullForm busy={busy} onStart={start} />}
      {mode === "level" && <LevelForm level={level} busy={busy} onStart={start} />}
      {mode === "one" && <OneForm busy={busy} onStart={start} />}
      {mode === "ladder" && <LadderForm busy={busy} onStart={start} />}
    </main>
  );
}

function CustomForm({ busy, onStart }) {
  const [counts, setCounts] = useState({});
  const [types, setTypes] = useState({});
  const [order, setOrder] = useState("asc");
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const setCount = (n, d) => setCounts((c) => {
    const v = Math.max(0, Math.min(10, (c[n] || 0) + d));
    const next = { ...c, [n]: v };
    if (!v) delete next[n];
    return next;
  });
  const nums = ALL_NUMS.filter((n) => counts[n]);
  return (
    <section className="form">
      <p className="form-text">Добавь любые задания: сколько угодно номеров и сколько угодно заданий каждого. Для номера можно выбрать тип.</p>
      <ul className="picker">
        {ALL_NUMS.map((n) => (
          <li key={n} className={counts[n] ? "is-on" : ""}>
            <div className="picker-row">
              <span className="picker-n">{numLabel(n)}</span>
              <span className="picker-title">{NUMBERS[n].title}<span className={"lvl lvl-" + NUMBERS[n].level}>{LEVEL_NAMES[NUMBERS[n].level]}</span></span>
              <span className="stepper">
                <button aria-label={`Убрать задание ${numLabel(n)}`} disabled={!counts[n]} onClick={() => setCount(n, -1)}>−</button>
                <b>{counts[n] || 0}</b>
                <button aria-label={`Добавить задание ${numLabel(n)}`} onClick={() => setCount(n, 1)}>+</button>
              </span>
            </div>
            {counts[n] > 0 && (
              <div className="chips chips-scroll picker-types">
                <button className={"chip" + (!types[n] || types[n] === "all" ? " is-on" : "")} onClick={() => setTypes({ ...types, [n]: "all" })}>Любой тип</button>
                {NUMBERS[n].types.map((tp) => (
                  <button key={tp.id} className={"chip" + (types[n] === tp.id ? " is-on" : "")} onClick={() => setTypes({ ...types, [n]: tp.id })}>{tp.title}</button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
      <Choice label="Порядок заданий" value={order} onChange={setOrder} options={[["asc", "По номерам, от простых к сложным"], ["mix", "Вперемешку"]]} />
      <StartButton busy={busy} disabled={!total} onClick={() => onStart({ mode: "custom", nums, counts, types, shuffle: order === "mix", title: "Мой вариант" })}>
        {total ? `Собрать вариант из ${total} заданий` : "Добавь задания кнопкой +"}
      </StartButton>
    </section>
  );
}

function FullForm({ busy, onStart }) {
  const [part, setPart] = useState("all");
  const [timer, setTimer] = useState(true);
  const nums = part === "p1" ? ALL_NUMS.filter((n) => n < 20) : ALL_NUMS;
  return (
    <section className="form">
      <p className="form-text">Как на настоящем ОГЭ: по одному заданию каждого номера, задания 1–5 на один сюжет.</p>
      <Choice label="Состав" value={part} onChange={setPart} options={[["all", "Все 25 заданий"], ["p1", "Только часть 1 (1–19)"]]} />
      <Toggle label={`Таймер ${part === "p1" ? "90" : "235"} минут, как на экзамене`} on={timer} onChange={setTimer} />
      <StartButton busy={busy} onClick={() => onStart({ mode: "full", nums, title: part === "p1" ? "Часть 1 ОГЭ" : "Полный вариант ОГЭ", minutes: timer ? (part === "p1" ? 90 : 235) : 0 })}>
        Собрать вариант из {part === "p1" ? 19 : 25} заданий
      </StartButton>
    </section>
  );
}

function LevelForm({ level, busy, onStart }) {
  const plan = LEVEL_PLAN[level || 3];
  const count = plan.nums.reduce((s, n) => s + (n === 1 ? 5 : 1), 0);
  return (
    <section className="form">
      <p className="form-text">{plan.note}</p>
      <div className="numset">
        {ALL_NUMS.map((n) => <span key={n} className={"nb" + (plan.nums.includes(n) ? " is-on" : "")}>{numLabel(n)}</span>)}
      </div>
      <p className="form-hint">Уровень можно поменять на главной, по жёлтой плашке.</p>
      <StartButton busy={busy} onClick={() => onStart({ mode: "level", nums: plan.nums, title: "Вариант под мой уровень", minutes: 0 })}>
        Собрать вариант из {count} заданий
      </StartButton>
    </section>
  );
}

function OneForm({ busy, onStart }) {
  const [num, setNum] = useState(8);
  const [type, setType] = useState("all");
  const [count, setCount] = useState(10);
  useEffect(() => setType("all"), [num]);
  return (
    <section className="form">
      <p className="form-text">Отрабатываем один номер, пока не начнёт получаться без ошибок.</p>
      <p className="form-label">Номер задания</p>
      <div className="numset pick">
        {ALL_NUMS.map((n) => (
          <button key={n} className={"nb" + (num === n ? " is-on" : "")} onClick={() => setNum(n)} aria-pressed={num === n}>{numLabel(n)}</button>
        ))}
      </div>
      <p className="form-sub">{NUMBERS[num].title}, {LEVEL_NAMES[NUMBERS[num].level].toLowerCase()} уровень</p>
      <p className="form-label">Тип</p>
      <div className="chips chips-scroll">
        <button className={"chip" + (type === "all" ? " is-on" : "")} onClick={() => setType("all")}>Любой</button>
        {NUMBERS[num].types.map((tp) => (
          <button key={tp.id} className={"chip" + (type === tp.id ? " is-on" : "")} onClick={() => setType(tp.id)}>{tp.title}</button>
        ))}
      </div>
      <Choice label="Сколько заданий" value={count} onChange={setCount} options={[[5, "5"], [10, "10"], [20, "20"]]} />
      <StartButton busy={busy} onClick={() => onStart({ mode: "one", nums: [num], type, count, title: `Задание ${numLabel(num)}: ${NUMBERS[num].title}` })}>
        Собрать {count} заданий №{numLabel(num)}
      </StartButton>
    </section>
  );
}

function LadderForm({ busy, onStart }) {
  const [from, setFrom] = useState(6);
  const [to, setTo] = useState(21);
  const [perNum, setPerNum] = useState(1);
  const nums = ALL_NUMS.filter((n) => n >= from && n <= to);
  const total = nums.reduce((s, n) => s + (n === 1 ? 5 : perNum), 0);
  return (
    <section className="form">
      <p className="form-text">Задания идут от простых к сложным: от меньшего номера к большему, от базового уровня к высокому.</p>
      <p className="form-label">С какого номера</p>
      <div className="numset pick">
        {ALL_NUMS.map((n) => (
          <button key={n} className={"nb" + (n === from ? " is-on" : n > from && n <= to ? " is-range" : "")} onClick={() => { setFrom(n); if (n > to) setTo(n); }}>{numLabel(n)}</button>
        ))}
      </div>
      <p className="form-label">По какой номер</p>
      <div className="numset pick">
        {ALL_NUMS.map((n) => (
          <button key={n} disabled={n < from} className={"nb" + (n === to ? " is-on" : n >= from && n < to ? " is-range" : "")} onClick={() => setTo(n)}>{numLabel(n)}</button>
        ))}
      </div>
      <Choice label="Заданий каждого номера" value={perNum} onChange={setPerNum} options={[[1, "1"], [2, "2"], [3, "3"]]} />
      <Ladder nums={nums} />
      <StartButton busy={busy} onClick={() => onStart({ mode: "ladder", nums, perNum, title: `По нарастающей: №${numLabel(from)}–${numLabel(to)}` })}>
        Собрать {total} заданий
      </StartButton>
    </section>
  );
}

function Ladder({ nums }) {
  const lv = { Б: 1, П: 2, В: 3 };
  return (
    <div className="ladder" aria-hidden="true">
      {nums.map((n) => <span key={n} className={"step step-" + NUMBERS[n].level} style={{ height: 10 + lv[NUMBERS[n].level] * 10 + (n % 20) }} />)}
    </div>
  );
}

function Choice({ label, value, onChange, options }) {
  return (
    <>
      <p className="form-label">{label}</p>
      <div className="chips">
        {options.map(([v, l]) => (
          <button key={v} className={"chip" + (value === v ? " is-on" : "")} onClick={() => onChange(v)}>{l}</button>
        ))}
      </div>
    </>
  );
}

function Toggle({ label, on, onChange }) {
  return (
    <button className={"toggle" + (on ? " is-on" : "")} role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span className="toggle-knob" />
      {label}
    </button>
  );
}

function StartButton({ busy, disabled, onClick, children }) {
  return (
    <div className="sticky">
      <button className="cta" disabled={busy || disabled} onClick={onClick}>{busy ? "Подбираю задания…" : children}</button>
    </div>
  );
}

/* ---------- прохождение ---------- */
export function VariantRun({ back, store = VARIANT_KEY, again = "Собрать новый вариант", keep = false }) {
  const [v, setV] = useState(() => loadVariant(store));
  const [, markGlobal] = useSolved();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!v?.minutes || v.finished) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [v]);
  if (!v) return <main className="page"><p className="lead">Вариант не найден. Собери новый.</p></main>;

  const update = (patch) => { const nv = { ...v, ...patch }; saveVariant(nv, store); setV(nv); };
  const mark = (t) => { markGlobal(t.id); update({ marks: { ...v.marks, [t.id]: true } }); };
  const done = Object.keys(v.marks).length;
  const left = v.minutes ? Math.max(0, v.started + v.minutes * 60000 - now) : 0;
  const mm = Math.floor(left / 60000), ss = Math.floor((left % 60000) / 1000);

  if (v.finished) return <Summary v={v} back={back} store={store} again={again} keep={keep} />;

  return (
    <main className="page">
      <p className="crumb">{v.tasks.length} заданий</p>
      <h1 className="h1">{v.title}</h1>
      <div className="run-bar">
        <div className="progress" aria-label={`Отмечено ${done} из ${v.tasks.length}`}>
          <span style={{ width: `${(done / v.tasks.length) * 100}%` }} />
        </div>
        <span className="run-count">{done} / {v.tasks.length}</span>
        {v.minutes > 0 && <span className={"timer" + (left < 600000 ? " is-low" : "")}>{mm}:{String(ss).padStart(2, "0")}</span>}
      </div>
      <ol className="tasks">
        {v.tasks.map((t, i) => (
          <Fragment key={t.id + i}>
            {t.ctx && t.ctx !== v.tasks[i - 1]?.ctx && v.contexts[t.ctx] && (
              <li className="context">
                <p className="context-cap">Общий текст к заданиям 1–5</p>
                <img src={IMG + v.contexts[t.ctx]} alt="Текст и рисунки к заданиям 1–5" loading="lazy" />
              </li>
            )}
            <TaskCard t={t} i={i + 1} label={`${i + 1}. Задание ${t.slot || t.num}`} done={!!v.marks[t.id]} onSolved={() => mark(t)} />
          </Fragment>
        ))}
      </ol>
      <div className="sticky">
        <button className="cta" onClick={() => update({ finished: true, ended: Date.now() })}>Завершить вариант</button>
      </div>
    </main>
  );
}

// Рекомендуемая ФИПИ шкала перевода первичного балла в отметку
const grade = (p) => (p >= 22 ? 5 : p >= 15 ? 4 : p >= 8 ? 3 : 2);

function Summary({ v, back, store, again, keep }) {
  const mins = Math.round(((v.ended || Date.now()) - v.started) / 60000);
  const byNum = useMemo(() => {
    const m = {};
    v.tasks.forEach((t) => {
      const n = t.slot ? "1–5" : String(t.num);
      m[n] ??= { all: 0, ok: 0 };
      m[n].all++;
      if (v.marks[t.id]) m[n].ok++;
    });
    return Object.entries(m).sort((a, b) => (a[0] === "1–5" ? 0 : +a[0]) - (b[0] === "1–5" ? 0 : +b[0]));
  }, [v]);
  const ok = Object.keys(v.marks).length;
  const points = v.tasks.reduce((sum, t) => sum + (v.marks[t.id] ? (t.num >= 20 ? 2 : 1) : 0), 0);
  const weak = byNum.filter(([, x]) => x.ok < x.all).map(([n]) => n);
  return (
    <main className="page">
      <p className="crumb">Итоги</p>
      <h1 className="h1">{ok} из {v.tasks.length}</h1>
      <p className="lead">{v.title}. Время: {mins} мин.</p>
      {v.scoring && (
        <p className="score">
          <b>{points}</b> из 31 первичных баллов, примерная отметка <b>«{grade(points)}»</b>.
          <span>Задания 20–25 считаются по 2 балла, если ты отметил их решёнными. Шкала — рекомендация ФИПИ, регион может её менять.</span>
        </p>
      )}
      <ul className="summary">
        {byNum.map(([n, x]) => (
          <li key={n} className={x.ok === x.all ? "is-ok" : "is-bad"}>
            <span className="summary-n">№{n}</span>
            <span>{x.ok} из {x.all}</span>
          </li>
        ))}
      </ul>
      {weak.length > 0 && <p className="form-text">Стоит повторить: {weak.map((n) => "№" + n).join(", ")}. Открой эти номера в «Банке ФИПИ», там теория и задания по типам.</p>}
      <div className="sticky">
        <button className="cta" onClick={() => { if (!keep) localStorage.removeItem(store); back(); }}>{again}</button>
      </div>
    </main>
  );
}
