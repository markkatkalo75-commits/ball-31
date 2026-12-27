// Сервер ИИ-учителя для раздела «Урок»: Cloudflare Worker + бесплатная квота Workers AI.
// Ключей нет: модель подключена привязкой AI, ученика узнаём по подписи Telegram.
import { DurableObject } from "cloudflare:workers";
import { verifyInitData } from "./telegram.js";
import { buildMessages, cleanHistory, tidy } from "./prompt.js";
import { lessonById, steps } from "../../webapp/src/lesson/lessons.js";

const MAX_BODY = 20_000;

export default {
  async fetch(req, env) {
    const cors = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      Vary: "Origin",
    };
    const reply = (status, body) => Response.json(body, { status, headers: cors });

    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method !== "POST") return reply(200, { ok: true, ready: Boolean(env.BOT_ID) });

    const raw = await req.text();
    if (raw.length > MAX_BODY) return reply(413, { error: "bad_request" });
    let body;
    try { body = JSON.parse(raw); } catch { return reply(400, { error: "bad_request" }); }

    const uid = await verifyInitData(body?.initData, env.BOT_ID, env.TELEGRAM_KEY);
    if (!uid) return reply(401, { error: "auth" });

    const lesson = lessonById(body.lesson);
    const step = lesson && Number.isInteger(body.step) ? steps(lesson)[body.step] : null;
    const history = cleanHistory(body.messages);
    if (!step || !history) return reply(400, { error: "bad_request" });

    const left = await env.QUOTA.get(env.QUOTA.idFromName(uid)).take(Number(env.DAILY_LIMIT) || 30);
    if (left < 0) return reply(429, { error: "limit" });

    try {
      const res = await env.AI.run(env.MODEL, {
        messages: buildMessages({ lesson, step, level: body.level, tries: body.tries, solved: body.solved === true, history }),
        max_completion_tokens: 500,
        temperature: 0.3,
        // Ответ и решение уже есть в промпте, поэтому рассуждения не нужны: так быстрее и дешевле.
        chat_template_kwargs: { enable_thinking: false },
      });
      const text = tidy(res?.choices?.[0]?.message?.content ?? res?.response);
      if (!text) throw new Error("пустой ответ модели");
      return reply(200, { text, left });
    } catch (e) {
      // Сюда же попадает исчерпанная дневная квота Workers AI
      console.error(e);
      return reply(503, { error: "busy" });
    }
  },
};

// Дневной лимит вопросов одного ученика
export class Quota extends DurableObject {
  async take(limit) {
    const day = new Date().toISOString().slice(0, 10);
    const saved = await this.ctx.storage.get("usage");
    const n = (saved?.day === day ? saved.n : 0) + 1;
    if (n > limit) return -1;
    await this.ctx.storage.put("usage", { day, n });
    return limit - n;
  }
}
