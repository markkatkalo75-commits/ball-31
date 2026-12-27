# «31 из 31» — Telegram Mini App для подготовки к ОГЭ по математике

- `webapp/` — Mini App (React + Vite): заставка, выбор уровня, главная с разделами.
- `bot/` — бот @ball_31_bot (grammY): /start с кнопкой и кнопка меню, открывающие приложение.
- `teacher/` — сервер ИИ-учителя для раздела «Урок» (Cloudflare Worker, модель Gemma 4 на Workers AI).

## Деплой

### 1. Mini App → GitHub Pages (бесплатно)
Workflow `.github/workflows/pages.yml` собирает `webapp` и публикует при каждом push в main. Settings → Pages → Source: GitHub Actions. Адрес: https://markkatkalo75-commits.github.io/ball-31/

### 1б. Альтернатива: Vercel
1. Залить репозиторий на GitHub.
2. vercel.com → Add New Project → выбрать репозиторий → Root Directory: `webapp`, Framework: Vite.
3. Deploy. Получится адрес вида `https://ball-31.vercel.app`.

### 2. Бот → Railway (или любой VPS с Docker)
1. railway.com → New Project → Deploy from GitHub → Root Directory: `bot`.
2. Variables: `BOT_TOKEN` (от @BotFather), `WEBAPP_URL` (адрес из шага 1), `GEMINI_API_KEY` (бесплатный ключ из aistudio.google.com — для ИИ-учителя).
3. Deploy. Бот работает через long polling, домен и вебхук не нужны.
   Альтернатива: `docker build -t ball31-bot bot && docker run -d --restart=always -e BOT_TOKEN=... -e WEBAPP_URL=... ball31-bot`

### 2б. ИИ-учитель в уроках → Cloudflare (бесплатно)
Сами уроки (`webapp/src/lesson/lessons.js`) работают и без сервера, он нужен только для чата с учителем.
1. dash.cloudflare.com → Workers & Pages → Create application → импорт репозитория с GitHub. Root directory: `teacher`, Deploy command: `npx wrangler deploy`.
2. В настройках воркера добавить переменную `BOT_ID`: цифры токена бота до двоеточия. Сам токен не нужен.
3. Адрес воркера (`https://ball31-teacher.….workers.dev`) вписать в `webapp/src/lesson/config.js`.

Квота Workers AI: 10 000 нейронов в день бесплатно; когда она кончается, чат отвечает «учитель занят», деньги на бесплатном тарифе не списываются. Лимит на ученика: `DAILY_LIMIT` в `teacher/wrangler.jsonc`.
Тесты: `cd teacher && npm i && npm test`.

### 3. BotFather
- При запуске бот сам ставит кнопку меню и описание.
- Для ссылки вида t.me/ball_31_bot/app: /newapp → выбрать бота → указать `WEBAPP_URL`.

## Локально
`cd webapp && npm i && npm run dev` — открывается в браузере (вне Telegram тоже работает).
`cd bot && npm i && BOT_TOKEN=... WEBAPP_URL=... node index.js`
