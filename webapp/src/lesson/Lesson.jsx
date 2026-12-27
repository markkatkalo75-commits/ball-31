import { useEffect, useState } from "react";
import { BLOCKS } from "../bank/catalog.js";
import { norm } from "../bank/Bank.jsx";
import { LEVELS } from "../levels.js";
import { LESSONS, PLANS, lessonById, steps } from "./lessons.js";
import { isDone, isStarted, loadLocal, saveProgress, syncProgress } from "./progress.js";
import Chat from "./Chat.jsx";
import Fig from "./Fig.jsx";

const tg = window.Telegram?.WebApp;
const numLabel = (n) => (n === 1 ? "1–5" : n);

// Не рвём короткие неравенства вида «k > 0» на две строки
const nb = (s) => s.replace(/ ([<>≤≥]) /g, "\u00a0$1\u00a0");

/* Список тем: следующий урок, план под уровень, остальные темы */
export function LessonHome({ level, go }) {
  const [prog, setProg] = useState(loadLocal);
  useEffect(() => { syncProgress().then(setProg); }, []);
  const plan = (PLANS[level] || PLANS[3]).map(lessonById);
  const next = plan.find((l) => isStarted(l, prog[l.id]) && !isDone(prog[l.id])) || plan.find((l) => !isDone(prog[l.id]))
    || LESSONS.find((l) => !isDone(prog[l.id]));
  const done = plan.filter((l) => isDone(prog[l.id])).length;
  const rest = LESSONS.filter((l) => !plan.includes(l));

  return (
    <main className="page">
      <h1 className="h1">Урок с ИИ-учителем</h1>
      <p className="lead">Короткое объяснение, три вопроса на понимание и три задачи. Если не выходит, учитель подскажет следующий шаг.</p>
      {next ? (
        <button className="lesson-next" onClick={() => go(next.id)}>
          <span className="lesson-next-title">{next.title}</span>
          <span className="lesson-next-about">Задание {numLabel(next.num)}. {next.goal}</span>
          <span className="lesson-next-go">{isStarted(next, prog[next.id]) ? "Продолжить урок" : "Начать урок"}</span>
        </button>
      ) : <p className="score">Все уроки пройдены. Теперь закрепляй их на вариантах, а слабые темы можно пройти ещё раз.</p>}

      <section className="block">
        <h2 className="block-title">Твой план</h2>
        <p className="block-note">Уровень «{(LEVELS.find((l) => l.id === level) || LEVELS[2]).title}». Пройдено {done} из {plan.length}.</p>
        <Rows list={plan} prog={prog} go={go} />
      </section>
      {BLOCKS.map((b) => {
        const list = rest.filter((l) => b.nums.includes(l.num));
        return list.length > 0 && (
          <section key={b.id} className="block">
            <h2 className="block-title">{b.title}</h2>
            <Rows list={list} prog={prog} go={go} />
          </section>
        );
      })}
    </main>
  );
}

function Rows({ list, prog, go }) {
  return (
    <ul className="lesson-list">
      {list.map((l) => {
        const p = prog[l.id];
        const state = isDone(p) ? `${p.best} из ${l.tasks.length}` : isStarted(l, p) ? "начат" : "";
        return (
          <li key={l.id}>
            <button className={"lesson-row" + (isDone(p) ? " is-done" : "")} onClick={() => go(l.id)}>
              <span className="lesson-n">{numLabel(l.num)}</span>
              <span className="lesson-row-title">{l.title}</span>
              <span className="lesson-state">{state}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/* Прохождение урока */
export function LessonRun({ id, level, back, open, toBank }) {
  const lesson = lessonById(id);
  const all = steps(lesson);
  const [pos, setPos] = useState(() => {
    const p = loadLocal()[id];
    return isStarted(lesson, p) ? { step: p.step, right: p.right || 0 } : { step: 0, right: 0 };
  });
  const { step, right } = pos;

  function advance(clean) {
    const isTask = step >= lesson.learn.length;
    const p = { step: step + 1, right: right + (isTask && clean ? 1 : 0) };
    const finished = p.step === all.length;
    const best = loadLocal()[id]?.best;
    saveProgress(id, finished ? { ...p, best: Math.max(p.right, best ?? 0) } : p);
    if (finished) tg?.HapticFeedback?.notificationOccurred?.("success");
    setPos(p);
    window.scrollTo(0, 0);
  }
  const restart = () => { saveProgress(id, { step: 0, right: 0 }); setPos({ step: 0, right: 0 }); window.scrollTo(0, 0); };

  if (step >= all.length) return <Finish lesson={lesson} right={right} level={level} back={back} open={open} restart={restart} toBank={toBank} />;
  const learn = step < lesson.learn.length;
  return (
    <main className="page">
      <p className="crumb">Задание {numLabel(lesson.num)}</p>
      <h1 className="h1">{lesson.title}</h1>
      <div className="run-bar">
        <div className="progress" aria-hidden="true"><span style={{ width: `${(step / all.length) * 100}%` }} /></div>
        <span className="run-count">{learn ? `Разбор ${step + 1} из ${lesson.learn.length}` : `Задача ${step - lesson.learn.length + 1} из ${lesson.tasks.length}`}</span>
      </div>
      <Step key={step} s={all[step]} step={step} lesson={lesson} level={level} last={step === all.length - 1} onNext={advance} />
      {learn && <button className="link lesson-go" onClick={() => { const p = { step: lesson.learn.length, right: 0 }; saveProgress(id, p); setPos(p); window.scrollTo(0, 0); }}>Я это знаю, сразу к задачам</button>}
    </main>
  );
}

function Step({ s, step, lesson, level, last, onNext }) {
  const [value, setValue] = useState("");
  const [wrongs, setWrongs] = useState([]);
  const [hints, setHints] = useState(0);
  const [state, setState] = useState("idle"); // idle | ok | shown
  const over = state !== "idle";

  function answer(v) {
    if (over || !v.trim()) return;
    const ok = s.opts ? v === s.a : norm(v) === norm(s.a);
    tg?.HapticFeedback?.notificationOccurred?.(ok ? "success" : "error");
    if (ok) return setState("ok");
    setWrongs((w) => [...w, v]);
    // Каждая ошибка открывает следующую подсказку
    setHints((h) => Math.min(s.hints.length, Math.max(h, wrongs.length + 1)));
  }

  return (
    <>
      <section className="lesson-card">
        {s.text && <p className="lesson-text">{nb(s.text)}</p>}
        {s.text && s.fig && <Fig fig={s.fig} />}
        <p className="lesson-q">{nb(s.q)}</p>
        {!s.text && s.fig && <Fig fig={s.fig} />}
        {s.opts ? (
          <div className="opts">
            {s.opts.map((o) => {
              const bad = wrongs.includes(o);
              return (
                <button key={o} className={"opt" + (over && o === s.a ? " is-ok" : bad ? " is-bad" : "")} disabled={over || bad} onClick={() => answer(o)}>{o}</button>
              );
            })}
          </div>
        ) : (
          <form className="answer" onSubmit={(e) => { e.preventDefault(); answer(value); }}>
            {/* На цифровой клавиатуре iPhone нет минуса */}
            <button type="button" className="sign" disabled={over} aria-label="Поменять знак" onClick={() => setValue((v) => (/^[-−]/.test(v) ? v.slice(1) : "-" + v))}>±</button>
            <input inputMode="decimal" placeholder="Твой ответ" aria-label="Ответ" value={value} readOnly={over} onChange={(e) => setValue(e.target.value)} />
            <button className="check" disabled={over || !value.trim()}>Проверить</button>
          </form>
        )}

        <div aria-live="polite">
          {state === "ok" && <p className="verdict ok">Верно!</p>}
          {!over && wrongs.length > 0 && <p className="verdict bad">Пока неверно. Посмотри подсказку и попробуй ещё раз.</p>}
          {!over && s.hints.slice(0, hints).map((h, i) => <p key={i} className="note"><b>Подсказка{s.hints.length > 1 ? ` ${i + 1}` : ""}</b>{nb(h)}</p>)}
          {over && <p className="note is-sol"><b>Решение</b>{nb(s.sol)}</p>}
        </div>

        {!over && (
          <div className="lesson-links">
            {hints < s.hints.length && <button className="link" onClick={() => setHints((h) => h + 1)}>{hints ? "Ещё подсказка" : "Подсказка"}</button>}
            {hints >= s.hints.length && <button className="link" onClick={() => setState("shown")}>Показать решение</button>}
          </div>
        )}
      </section>
      {over && <button className="cta lesson-go" onClick={() => onNext(state === "ok" && !wrongs.length && !hints)}>{last ? "Завершить урок" : "Дальше"}</button>}
      <Chat lesson={lesson.id} step={step} level={level} tries={wrongs.length} wrong={wrongs.at(-1)} solved={over} />
    </>
  );
}

function Finish({ lesson, right, level, back, open, restart, toBank }) {
  const n = lesson.tasks.length;
  const prog = loadLocal();
  const plan = PLANS[level] || PLANS[3];
  const next = lessonById(plan.find((id) => id !== lesson.id && !isDone(prog[id])));
  return (
    <main className="page">
      <p className="crumb">{lesson.title}</p>
      <h1 className="h1">{right === n ? "Урок пройден на отлично" : "Урок пройден"}</h1>
      <p className="lead">Без подсказок и ошибок решено задач: {right} из {n}. {right === n ? "Закрепи тему на заданиях ФИПИ." : "Повтори урок или потренируйся на заданиях ФИПИ с этим номером."}</p>
      <div className="demo-runs">
        {next && <button className="demo-run is-main" onClick={() => open(next.id)}><span className="demo-run-title">Следующий урок: {next.title}</span><span className="demo-run-about">Задание {numLabel(next.num)}</span></button>}
        <button className="demo-run" onClick={() => toBank(lesson.num)}><span className="demo-run-title">Задания ФИПИ № {numLabel(lesson.num)}</span><span className="demo-run-about">Тренировка на настоящих заданиях</span></button>
        <button className="demo-run" onClick={restart}><span className="demo-run-title">Пройти урок ещё раз</span></button>
        <button className="demo-run" onClick={back}><span className="demo-run-title">Все темы</span></button>
      </div>
    </main>
  );
}
