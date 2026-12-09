import { Bot, InlineKeyboard } from "grammy";

const { BOT_TOKEN, WEBAPP_URL } = process.env;
if (!BOT_TOKEN) throw new Error("BOT_TOKEN не задан");
if (!WEBAPP_URL) throw new Error("WEBAPP_URL не задан");

const bot = new Bot(BOT_TOKEN);
const openApp = () => new InlineKeyboard().webApp("📚 Открыть «31 из 31»", WEBAPP_URL);

bot.command("start", (ctx) =>
  ctx.reply(
    "Привет! Это «31 из 31» — готовимся к ОГЭ по математике на максимальный балл 💯\n\n" +
      "Внутри: уроки с ИИ-учителем под твой уровень, банк заданий ФИПИ, демоверсии и варианты, собранные под твои слабые места.",
    { reply_markup: openApp() }
  )
);

bot.on("message", (ctx) => ctx.reply("Всё самое интересное — в приложении 👇", { reply_markup: openApp() }));

// Кнопка меню слева от поля ввода сразу открывает приложение
await bot.api.setChatMenuButton({ menu_button: { type: "web_app", text: "31 из 31", web_app: { url: WEBAPP_URL } } });
await bot.api.setMyDescription("Подготовка к ОГЭ по математике на 31 балл из 31: ИИ-учитель, банк ФИПИ, демоверсии.");

bot.catch((e) => console.error(e));
bot.start({ onStart: (me) => console.log(`@${me.username} запущен`) });
