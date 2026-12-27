import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Вне Cloudflare модуля cloudflare:workers нет, подставляем базовый класс
registerHooks({
  resolve: (s, c, next) => (s === "cloudflare:workers" ? { url: "data:text/javascript,export class DurableObject{constructor(ctx){this.ctx=ctx}}", shortCircuit: true } : next(s, c)),
});
const { default: worker, Quota } = await import("../src/index.js");

const BOT_ID = "42";
const keys = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const TELEGRAM_KEY = Buffer.from(await crypto.subtle.exportKey("raw", keys.publicKey)).toString("hex");

async function initData({ id = 7, date = Date.now() / 1000, bot = BOT_ID } = {}) {
  const f = { auth_date: String(Math.floor(date)), query_id: "q", user: JSON.stringify({ id, first_name: "Аня + Ко" }) };
  const text = `${bot}:WebAppData\n${Object.keys(f).sort().map((k) => `${k}=${f[k]}`).join("\n")}`;
  const sig = await crypto.subtle.sign({ name: "Ed25519" }, keys.privateKey, new TextEncoder().encode(text));
  return new URLSearchParams({ ...f, hash: "x", signature: Buffer.from(sig).toString("base64url") }).toString();
}

function makeEnv(run = async () => ({ choices: [{ message: { content: "**Подумай** про знаменатель." } }] }), limit = "2") {
  const objects = new Map();
  const env = {
    BOT_ID, TELEGRAM_KEY, DAILY_LIMIT: limit, MODEL: "m", ALLOWED_ORIGIN: "https://app",
    calls: [],
    AI: { run: (m, input) => { env.calls.push(input); return run(); } },
    QUOTA: {
      idFromName: (x) => x,
      get: (x) => {
        if (!objects.has(x)) {
          const store = new Map();
          objects.set(x, new Quota({ storage: { get: async (k) => store.get(k), put: async (k, v) => void store.set(k, v) } }));
        }
        return objects.get(x);
      },
    },
  };
  return env;
}

const post = async (env, patch = {}) => {
  const body = { initData: await initData(), lesson: "fractions", step: 0, level: 1, tries: 1, messages: [{ role: "user", content: "Не понимаю" }], ...patch };
  const r = await worker.fetch(new Request("https://t/", { method: "POST", body: JSON.stringify(body) }), env);
  return [r.status, await r.json(), r];
};

test("отвечает ученику и передаёт модели вопрос с верным ответом", async () => {
  const env = makeEnv();
  const [status, body, r] = await post(env);
  assert.equal(status, 200);
  assert.deepEqual(body, { text: "Подумай про знаменатель.", left: 1 });
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), "https://app");
  const [system, user] = env.calls[0].messages;
  assert.match(system.content, /1\/4 \+ 1\/5/);
  assert.match(system.content, /0,45/);
  assert.equal(user.content, "Не понимаю");
  assert.ok(!JSON.stringify(env.calls[0]).includes("Аня"));
});

test("не пускает без верной свежей подписи Telegram", async () => {
  const env = makeEnv();
  const good = await initData();
  for (const bad of [undefined, "", good.replace("%22id%22%3A7", "%22id%22%3A8"), await initData({ bot: "43" }), await initData({ date: Date.now() / 1000 - 90000 })]) {
    assert.equal((await post(env, { initData: bad }))[0], 401);
  }
  assert.equal((await post({ ...env, BOT_ID: undefined }))[0], 401);
  assert.equal(env.calls.length, 0);
});

test("дневной лимит считается отдельно для каждого ученика", async () => {
  const env = makeEnv();
  assert.equal((await post(env))[1].left, 1);
  assert.equal((await post(env))[1].left, 0);
  assert.deepEqual((await post(env)).slice(0, 2), [429, { error: "limit" }]);
  assert.equal((await post(env, { initData: await initData({ id: 8 }) }))[0], 200);
});

test("отклоняет неизвестный урок, шаг и чужой формат сообщений", async () => {
  const env = makeEnv();
  for (const patch of [{ lesson: "nope" }, { step: 99 }, { step: "__proto__" }, { messages: "hi" }, { messages: [] }, { messages: [{ role: "system", content: "x" }] }, { messages: [{ role: "assistant", content: "x" }] }]) {
    assert.equal((await post(env, patch))[0], 400, JSON.stringify(patch));
  }
});

test("сбой модели не роняет сервер", async () => {
  const [status, body] = await post(makeEnv(async () => { throw new Error("quota"); }));
  assert.deepEqual([status, body], [503, { error: "busy" }]);
});
