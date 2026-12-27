import { Fragment, useEffect, useMemo, useState } from "react";
import { BLOCKS, NUMBERS, LEVEL_NAMES } from "./catalog.js";
import theory from "./theory.json";

const tg = window.Telegram?.WebApp;
export const IMG = import.meta.env.BASE_URL + "bank/img/";
const SOLVED_KEY = "oge_solved";
const PAGE = 15;

const DATA = import.meta.env.BASE_URL + "bank/";
const cache = {};
export function useJson(path) {
  const [data, setData] = useState(cache[path] ?? null);
  useEffect(() => {
    if (cache[path]) { setData(cache[path]); return; }
    fetch(DATA + path).then((r) => r.json()).then((d) => { cache[path] = d; setData(d); }).catch(() => setData(false));
  }, [path]);
  return data;
}

export function useSolved() {
  const [solved, setSolved] = useState(() => new Set(JSON.parse(localStorage.getItem(SOLVED_KEY) || "[]")));
  const mark = (id) => setSolved((s) => {
    const n = new Set(s).add(id);
    localStorage.setItem(SOLVED_KEY, JSON.stringify([...n]));
    return n;
  });
  return [solved, mark];
}

/* Список номеров: фильтр по уровню, группы по блокам */
export function BankHome({ go }) {
  const index = useJson("index.json");
  const [solved] = useSolved();
  const [level, setLevel] = useState("all");
  const count = useMemo(() => {
    const c = {};
    if (index) Object.entries(index.ids).forEach(([n, ids]) => {
      c[n] = { all: ids.length, done: ids.filter((id) => solved.has(id)).length };
    });
    return c;
  }, [index, solved]);

  return (
    <main className="page">
      <h1 className="h1">Банк ФИПИ</h1>
      <p className="lead">{index ? `${index.total} заданий из открытого банка ФИПИ и демоверсии` : "Задания из открытого банка ФИПИ"}, по номерам экзамена, уровню сложности и типу.</p>
      <div className="chips" role="tablist" aria-label="Уровень сложности">
        {[["all", "Все"], ["Б", "Базовый"], ["П", "Повышенный"], ["В", "Высокий"]].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={level === k} className={"chip" + (level === k ? " is-on" : "")} onClick={() => setLevel(k)}>{l}</button>
        ))}
      </div>
      <button className="spravka-link" onClick={() => go("spravka")}>Справочные материалы с экзамена</button>
      {BLOCKS.map((b) => {
        const nums = b.nums.filter((n) => level === "all" || NUMBERS[n].level === level);
        if (!nums.length) return null;
        return (
          <section key={b.id} className="block">
            <h2 className="block-title">{b.title}</h2>
            {b.note && <p className="block-note">{b.note}</p>}
            <ul className="nums">
              {nums.map((n) => {
                const c = count[n] || { all: 0, done: 0 };
                return (
                  <li key={n}>
                    <button className="num" onClick={() => go(n)}>
                      <span className="num-n">{NUMBERS[n].label || n}</span>
                      <span className="num-title">{NUMBERS[n].title}</span>
                      <span className="num-meta">
                        <span className={"lvl lvl-" + NUMBERS[n].level}>{LEVEL_NAMES[NUMBERS[n].level]}</span>
                        <span>{c.all ? `${c.done} из ${c.all}` : "…"}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </main>
  );
}

/* Экран номера: типы, теория, задания */
export function BankNumber({ num }) {
  const data = useJson(`n/${num}.json`);
  const [solved, mark] = useSolved();
  const [type, setType] = useState("all");
  const [showTheory, setShowTheory] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => setLimit(PAGE), [type]);
  const info = NUMBERS[num];
  const list = data ? data.tasks : [];
  const byType = (id) => list.filter((t) => t.type === id).length;
  const filtered = list.filter((t) => type === "all" || t.type === type);
  const shown = filtered.slice(0, limit);

  return (
    <main className="page">
      <p className="crumb">Задание {num}</p>
      <h1 className="h1">{info.title}</h1>
      <p className="num-head-meta">
        <span className={"lvl lvl-" + info.level}>{LEVEL_NAMES[info.level]} уровень</span>
        <span>{num >= 20 ? "2 балла, развёрнутое решение" : "1 балл, краткий ответ"}</span>
      </p>

      <div className="chips chips-scroll" aria-label="Тип задания">
        <button className={"chip" + (type === "all" ? " is-on" : "")} onClick={() => setType("all")}>Все <b>{list.length}</b></button>
        {info.types.map((tp) => {
          const n = byType(tp.id);
          return (
            <button key={tp.id} disabled={!n} className={"chip" + (type === tp.id ? " is-on" : "")} onClick={() => setType(tp.id)}>
              {tp.title} <b>{n}</b>
            </button>
          );
        })}
      </div>

      <button className="theory-toggle" aria-expanded={showTheory} onClick={() => setShowTheory((v) => !v)}>
        {showTheory ? "Скрыть теорию" : "Теория и приёмы решения"}
      </button>
      {showTheory && <Theory text={theory[num]} />}

      {data === null && <p className="block-note">Загружаю задания…</p>}
      {data && shown.length === 0 ? (
        <div className="empty">
          <p>Заданий этого номера пока нет.</p>
          <p className="block-note">Они появятся после загрузки открытого банка ФИПИ. А пока можно разобрать теорию выше.</p>
        </div>
      ) : (
        <ol className="tasks">
          {shown.map((t, i) => (
            <Fragment key={t.id}>
              {t.ctx && t.ctx !== shown[i - 1]?.ctx && (
                <li className="context">
                  <p className="context-cap">Общий текст к заданиям 1–5. Прочитай его, затем реши задания ниже.</p>
                  <img src={IMG + data.contexts[t.ctx]} alt="Текст и рисунки к заданиям 1–5" loading="lazy" />
                </li>
              )}
              <TaskCard t={t} i={i + 1} done={solved.has(t.id)} onSolved={() => mark(t.id)} />
            </Fragment>
          ))}
        </ol>
      )}
      {filtered.length > limit && (
        <button className="more" onClick={() => setLimit((l) => l + PAGE)}>Показать ещё {Math.min(PAGE, filtered.length - limit)} из {filtered.length - limit}</button>
      )}
    </main>
  );
}

const BOT = "ball_31_bot";
function openTeacher(t) {
  const link = `https://t.me/${BOT}?start=t_${t.num}_${t.id}`;
  tg?.HapticFeedback?.impactOccurred?.("light");
  if (tg?.openTelegramLink) tg.openTelegramLink(link);
  else window.open(link, "_blank");
}

export const norm = (s) => String(s).trim().toLowerCase().replace(/\s+/g, "").replace(/\./g, ",").replace(/[−–—]/g, "-").replace(/км\/ч|см|мм|м$/g, "");

export function TaskCard({ t, i, done, onSolved, label }) {
  const [value, setValue] = useState("");
  const [state, setState] = useState(done ? "ok" : "idle");
  const [showAns, setShowAns] = useState(false);
  const [showSol, setShowSol] = useState(false);
  const part2 = t.num >= 20;

  function check(e) {
    e.preventDefault();
    if (!value.trim()) return;
    const ok = t.answer.some((a) => norm(a) === norm(value));
    setState(ok ? "ok" : "bad");
    tg?.HapticFeedback?.notificationOccurred?.(ok ? "success" : "error");
    if (ok) onSolved();
  }

  return (
    <li className={"task" + (state === "ok" ? " is-ok" : "")}>
      <div className="task-top">
        <span className="task-i">{label || `№ ${i}`}</span>
        <span className="task-src">{t.source}</span>
        {state === "ok" && <span className="task-done">решено</span>}
      </div>
      <img className="task-img" src={IMG + t.img} alt={`Условие задания ${t.num}`} loading="lazy" />
      {t.answer && (
        <form className="answer" onSubmit={check}>
          <input
            inputMode={t.num === 11 ? "numeric" : "decimal"}
            placeholder={part2 ? "Ответ (по желанию)" : "Твой ответ"}
            value={value}
            onChange={(e) => { setValue(e.target.value); if (state === "bad") setState("idle"); }}
            aria-label="Ответ"
          />
          <button className="check">Проверить</button>
        </form>
      )}
      {!t.answer && !t.solution && (
        <div className="selfcheck">
          <span>Реши и проверь ответ с ИИ-учителем или просто отметь, если решил.</span>
          <button className={"chip" + (state === "ok" ? " is-on" : "")} onClick={() => { if (state !== "ok") { setState("ok"); onSolved(); } }}>
            {state === "ok" ? "Решено" : "Я решил"}
          </button>
        </div>
      )}
      {state === "bad" && <p className="verdict bad">Пока неверно. Проверь вычисления и попробуй ещё раз.</p>}
      {state === "ok" && t.answer && <p className="verdict ok">Верно!</p>}
      <button className="teacher-btn" onClick={() => openTeacher(t)}>
        <span aria-hidden="true">✦</span> Решить и проверить с ИИ-учителем
      </button>
      <div className="task-actions">
        {t.answer && !part2 && state !== "ok" && (
          <button className="link" onClick={() => setShowAns((v) => !v)}>{showAns ? "Скрыть ответ" : "Показать ответ"}</button>
        )}
        {t.solution && (
          <button className="link" onClick={() => { setShowSol((v) => !v); if (!showSol && !t.answer) onSolved(); }}>
            {showSol ? "Скрыть решение" : "Показать решение и критерии"}
          </button>
        )}
      </div>
      {showAns && <p className="verdict">Ответ: {t.answer.join(" или ")}</p>}
      {showSol && <img className="task-img sol" src={IMG + t.solution} alt={`Решение задания ${t.num}`} loading="lazy" />}
    </li>
  );
}

function Theory({ text }) {
  const html = (s) => s.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  const blocks = [];
  let ul = null;
  text.split("\n").forEach((line, k) => {
    const l = line.trim();
    if (!l || l === "---") { ul = null; return; }
    if (/^[-*] /.test(l)) {
      if (!ul) { ul = []; blocks.push({ ul }); }
      ul.push(l.slice(2));
    } else { ul = null; blocks.push({ p: l, k }); }
  });
  return (
    <div className="theory">
      {blocks.map((b, i) => b.ul
        ? <ul key={i}>{b.ul.map((x, j) => <li key={j} dangerouslySetInnerHTML={{ __html: html(x) }} />)}</ul>
        : <p key={i} dangerouslySetInnerHTML={{ __html: html(b.p) }} />)}
      <p className="block-note">Конспект школы «31 из 31» по кодификатору ФИПИ.</p>
    </div>
  );
}

export function Spravka() {
  return (
    <main className="page">
      <h1 className="h1">Справочные материалы</h1>
      <p className="lead">Эти листы выдают вместе с вариантом на экзамене. Пользоваться ими можно и нужно.</p>
      {["spravka_20", "spravka_21", "spravka_30", "spravka_31"].map((s) => (
        <img key={s} className="task-img spravka" src={IMG + s + ".png"} alt="Справочные материалы ОГЭ по математике" loading="lazy" />
      ))}
    </main>
  );
}
