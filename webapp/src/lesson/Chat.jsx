import { useEffect, useRef, useState } from "react";
import { TEACHER_URL } from "./config.js";

const tg = window.Telegram?.WebApp;
const ERRORS = {
  auth: "Не получилось тебя узнать. Закрой приложение и открой его снова из бота @ball_31_bot.",
  limit: "На сегодня вопросы закончились. Завтра продолжим, а пока помогут подсказки к задаче.",
  busy: "Учитель сейчас занят. Попробуй через минуту или открой подсказку.",
  net: "Нет связи с учителем. Проверь интернет и попробуй ещё раз.",
};

async function askTeacher(body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 40000);
  try {
    const r = await fetch(TEACHER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, initData: tg?.initData || "" }),
      signal: ctrl.signal,
    });
    const d = await r.json();
    return d.text ? { text: d.text } : { error: ERRORS[d.error] || ERRORS.busy };
  } catch {
    return { error: ERRORS.net };
  } finally {
    clearTimeout(timer);
  }
}

// Чат по текущему шагу урока. wrong: последний неверный ответ ученика
export default function Chat({ lesson, step, level, tries, wrong, solved }) {
  const [log, setLog] = useState([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { if (log.length) end.current?.scrollIntoView({ block: "nearest" }); }, [log, busy]);

  if (!TEACHER_URL) return null;
  if (!tg?.initData)
    return (
      <section className="chat">
        <h2 className="chat-title">Спроси учителя</h2>
        <p className="chat-note">Учитель отвечает в Telegram: открой приложение из бота @ball_31_bot.</p>
      </section>
    );

  async function send(content) {
    const q = content.trim();
    if (!q || busy) return;
    const next = [...log.filter((m) => !m.error), { role: "user", content: q }];
    setLog(next);
    setText("");
    setBusy(true);
    const res = await askTeacher({ lesson, step, level, tries, solved, messages: next });
    if (!alive.current) return;
    setBusy(false);
    // При ошибке убираем вопрос из истории и возвращаем его в поле
    if (res.error) { setLog([...next.slice(0, -1), { role: "assistant", content: res.error, error: true }]); setText(q); }
    else setLog([...next, { role: "assistant", content: res.text }]);
  }

  const quick = solved
    ? ["Почему решается именно так?", "Дай похожую задачу"]
    : [...(wrong ? [`Мой ответ: ${wrong}. Где ошибка?`] : ["С чего начать?"]), "Объясни проще"];

  return (
    <section className="chat">
      <h2 className="chat-title">Спроси учителя</h2>
      <p className="chat-note">Это ИИ, он может ошибаться. Не пиши ему личные данные.</p>
      {(log.length > 0 || busy) && (
        <ul className="chat-log" aria-live="polite">
          {log.map((m, i) => <li key={i} className={"msg" + (m.role === "user" ? " is-me" : "")}>{m.content}</li>)}
          {busy && <li className="msg">Думаю…</li>}
        </ul>
      )}
      <div className="chips">
        {quick.map((q) => <button key={q} className="chip" disabled={busy} onClick={() => send(q)}>{q}</button>)}
      </div>
      <form className="answer" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder="Твой вопрос" aria-label="Вопрос учителю" />
        <button className="check" disabled={busy || !text.trim()}>Спросить</button>
      </form>
      <div ref={end} />
    </section>
  );
}
