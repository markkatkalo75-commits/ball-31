// ИИ-учитель: разбирает задания банка ФИПИ прямо в чате бота.
// Модель — бесплатный уровень Gemini API (ключ GEMINI_API_KEY из Google AI Studio).
import { GoogleGenAI } from "@google/genai";

const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 40);
const MAX_TURNS = 12;

const SYSTEM = `Ты — ИИ-учитель онлайн-школы «31 из 31», готовишь школьника к ОГЭ по математике.
Говоришь с учеником на «ты», дружелюбно и коротко.

Тебе дают картинку с заданием из открытого банка ФИПИ. Сначала сам внимательно реши задание и получи верный ответ, но не показывай это решение сразу.
- Если ученик прислал ответ: скажи, верный он или нет. Если неверный, не называй правильный ответ сразу. Объясни, где вероятнее всего ошибка, и дай подсказку, чтобы он попробовал ещё раз. После второй неудачной попытки или по просьбе покажи решение.
- Если ученик просит подсказку: дай один следующий шаг, без ответа.
- Если просит решение: реши пошагово, коротко, и в конце напиши «Ответ: …» в формате бланка ОГЭ (десятичная дробь через запятую, без единиц измерения).
- Если прислано фото решения (часть 2): проверь его по критериям ФИПИ, назови балл (0, 1 или 2) и что нужно исправить.

Оформление: это Telegram, он не показывает LaTeX и Markdown. Пиши обычным текстом, формулы — символами Юникода (√, ², ³, ·, ÷, ≤, ≥, π, °, ½). Не используй *, #, $ и обратные кавычки. Абзацы короткие.`;

const sessions = new Map(); // userId -> { task, images, messages }
const usage = new Map(); // userId -> { day, n }

let client;
const api = () => (client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }));

export const teacherReady = () => Boolean(process.env.GEMINI_API_KEY);

const imgCache = new Map();
async function imagePart(url) {
  if (!imgCache.has(url)) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    imgCache.set(url, Buffer.from(await r.arrayBuffer()).toString("base64"));
    if (imgCache.size > 300) imgCache.delete(imgCache.keys().next().value);
  }
  return { inlineData: { mimeType: "image/png", data: imgCache.get(url) } };
}

function overLimit(uid) {
  const day = new Date().toISOString().slice(0, 10);
  const u = usage.get(uid);
  if (!u || u.day !== day) { usage.set(uid, { day, n: 1 }); return false; }
  u.n += 1;
  return u.n > DAILY_LIMIT;
}

const cache = new Map();
async function bankJson(base, path) {
  if (!cache.has(path)) {
    const r = await fetch(new URL(`bank/${path}`, base));
    if (!r.ok) throw new Error(`bank/${path}: ${r.status}`);
    cache.set(path, await r.json());
  }
  return cache.get(path);
}

// start-параметр вида t_<номер>_<id задания>
export async function loadTask(base, param) {
  const m = /^t_(\d+)_([\w-]+)$/.exec(param || "");
  if (!m) return null;
  const data = await bankJson(base, `n/${m[1]}.json`);
  const task = data.tasks.find((t) => t.id === m[2]);
  if (!task) return null;
  const img = (p) => new URL(`bank/img/${p}`, base).href;
  const images = [];
  if (task.ctx && data.contexts[task.ctx]) images.push(img(data.contexts[task.ctx]));
  images.push(img(task.img));
  return { task, images };
}

export function startSession(uid, loaded) {
  sessions.set(uid, { ...loaded, messages: [] });
}

export const hasSession = (uid) => sessions.has(uid);

// parts — части сообщения ученика в формате Gemini: { text } и { inlineData }
export async function ask(uid, parts) {
  const s = sessions.get(uid);
  if (!s) return null;
  if (overLimit(uid)) return `На сегодня лимит разборов исчерпан (${DAILY_LIMIT}). Завтра продолжим 💪`;

  if (s.messages.length === 0) {
    const note = s.task.num === 1 && s.images.length > 1
      ? "Первая картинка — общее условие для заданий 1–5, вторая — само задание."
      : "";
    parts = [
      ...(await Promise.all(s.images.map(imagePart))),
      { text: `Задание № ${s.task.num} из банка ФИПИ. ${note}` },
      ...parts,
    ];
  }
  s.messages.push({ role: "user", parts });

  let res;
  try {
    res = await api().models.generateContent({
      model: MODEL,
      contents: s.messages,
      config: { systemInstruction: SYSTEM },
    });
  } catch (e) {
    s.messages.pop();
    if (e?.status === 429) return "Учитель сейчас очень занят: бесплатный лимит запросов на эту минуту или день закончился. Попробуй чуть позже 🙏";
    throw e;
  }

  const reply = res.candidates?.[0]?.content;
  const text = res.text?.trim();
  if (!reply || !text) {
    s.messages.pop();
    return "Не получилось разобрать это задание. Попробуй переформулировать вопрос.";
  }
  // Возвращаем ответ модели целиком: в нём служебные подписи её рассуждений.
  s.messages.push(reply);
  if (s.messages.length >= MAX_TURNS * 2) sessions.delete(uid);
  return text;
}
