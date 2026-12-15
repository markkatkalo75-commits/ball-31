import { Bot, InlineKeyboard } from "grammy";
import { ask, hasSession, loadTask, startSession, teacherReady } from "./teacher.js";

const { BOT_TOKEN, WEBAPP_URL } = process.env;
if (!BOT_TOKEN) throw new Error("BOT_TOKEN не задан");
if (!WEBAPP_URL) throw new Error("WEBAPP_URL не задан");
const BASE = WEBAPP_URL.endsWith("/") ? WEBAPP_URL : WEBAPP_URL + "/";

const bot = new Bot(BOT_TOKEN);
const openApp = () => new InlineKeyboard().webApp("📚 Открыть «31 из 31»", WEBAPP_URL);
const taskKb = () => new InlineKeyboard().text("💡 Подсказка", "hint").text("✅ Покажи решение", "solve");

const welcome = (ctx) =>
  ctx.reply(
    "Привет! Это «31 из 31» — готовимся к ОГЭ по математике на максимальный балл 💯\n\n" +
      "Внутри: уроки с ИИ-учителем под твой уровень, банк заданий ФИПИ, демоверсии и варианты, собранные под твои слабые места.",
    { reply_markup: openApp() }
  );

// Telegram режет сообщения длиннее 4096 символов
async function replyLong(ctx, text, extra) {
  const parts = text.match(/[\s\S]{1,4000}(\n|$)|[\s\S]{1,4000}/g) || [text];
  for (let i = 0; i < parts.length; i++) await ctx.reply(parts[i], i === parts.length - 1 ? extra : undefined);
}

async function teach(ctx, content) {
  if (!teacherReady()) return ctx.reply("ИИ-учитель скоро заработает. Пока проверь ответ в приложении 👇", { reply_markup: openApp() });
  await ctx.replyWithChatAction("typing");
  const typing = setInterval(() => ctx.replyWithChatAction("typing").catch(() => {}), 4500);
  try {
    const answer = await ask(ctx.from.id, content);
    const more = hasSession(ctx.from.id) ? taskKb() : openApp();
    await replyLong(ctx, answer ?? "Открой задание в приложении и нажми «Разобрать с ИИ-учителем» 👇", { reply_markup: more });
  } catch (e) {
    console.error(e);
    await ctx.reply("Учитель задумался и не ответил 😅 Попробуй ещё раз через минуту.");
  } finally {
    clearInterval(typing);
  }
}

bot.command("start", async (ctx) => {
  const param = ctx.match;
  if (!param) return welcome(ctx);
  const loaded = await loadTask(BASE, param).catch((e) => (console.error(e), null));
  if (!loaded) return welcome(ctx);
  startSession(ctx.from.id, loaded);
  const { task, images } = loaded;
  for (const url of images) await ctx.replyWithPhoto(url);
  await ctx.reply(
    `Разбираем задание № ${task.num} (${task.source}).\n\n` +
      "Напиши свой ответ — я проверю и объясню, где ошибка. Для части 2 можно прислать фото решения. " +
      "Или нажми кнопку ниже.",
    { reply_markup: taskKb() }
  );
});

bot.callbackQuery(["hint", "solve"], async (ctx) => {
  await ctx.answerCallbackQuery();
  const text = ctx.callbackQuery.data === "hint" ? "Дай подсказку, пожалуйста." : "Покажи решение, пожалуйста.";
  await teach(ctx, [{ text }]);
});

bot.on("message:photo", async (ctx) => {
  if (!hasSession(ctx.from.id)) return ctx.reply("Сначала открой задание в приложении 👇", { reply_markup: openApp() });
  const file = await ctx.getFile(); // самое большое фото
  const r = await fetch(`https://api.telegram.org/file/bot${BOT_TOKEN}/${file.file_path}`);
  const data = Buffer.from(await r.arrayBuffer()).toString("base64");
  await teach(ctx, [
    { inlineData: { mimeType: "image/jpeg", data } },
    { text: ctx.message.caption || "Вот моё решение. Проверь, пожалуйста." },
  ]);
});

bot.on("message:text", async (ctx) => {
  if (!hasSession(ctx.from.id)) return ctx.reply("Всё самое интересное — в приложении 👇", { reply_markup: openApp() });
  await teach(ctx, [{ text: `Ученик: ${ctx.message.text}` }]);
});

// Кнопка меню слева от поля ввода сразу открывает приложение
await bot.api.setChatMenuButton({ menu_button: { type: "web_app", text: "31 из 31", web_app: { url: WEBAPP_URL } } });
await bot.api.setMyDescription("Подготовка к ОГЭ по математике на 31 балл из 31: ИИ-учитель, банк ФИПИ, демоверсии.");

bot.catch((e) => console.error(e));
bot.start({ onStart: (me) => console.log(`@${me.username} запущен`) });
