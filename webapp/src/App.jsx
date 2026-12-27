import { useEffect, useState } from "react";
import Student from "./Student.jsx";
import { LEVELS, loadLevel, saveLevel } from "./levels.js";
import { BankHome, BankNumber, Spravka } from "./bank/Bank.jsx";
import { Builder, VariantRun } from "./build/Builder.jsx";
import { DemoHome, DEMO_KEY, varKey } from "./demo/Demo.jsx";

const tg = window.Telegram?.WebApp;
const haptic = (t = "light") => tg?.HapticFeedback?.impactOccurred?.(t);

const SECTIONS = [
  { id: "lesson", title: "Урок с ИИ-учителем", about: "Разбираем темы по твоему уровню, с подсказками, а не готовыми ответами.", icon: "lesson" },
  { id: "bank", title: "Банк ФИПИ", about: "Задания из открытого банка, по номерам 1–25.", icon: "bank" },
  { id: "demo", title: "Демоверсии и варианты", about: "Демоверсия 2027 и 30 готовых вариантов из банка ФИПИ: реши как на экзамене и узнай отметку.", icon: "demo" },
  { id: "build", title: "Собрать вариант с ИИ", about: "Полный вариант, один номер или задания по нарастающей сложности.", icon: "build" },
];

export default function App() {
  const [screen, setScreen] = useState("splash");
  const [level, setLevel] = useState(null);
  // Маршрут внутри разделов: ["bank"], ["bank", 11], ["bank", "spravka"]
  const [route, setRoute] = useState([]);
  const section = route[0] || null;
  const setSection = (id) => setRoute(id ? [id] : []);
  const push = (x) => { haptic(); setRoute((r) => [...r, x]); window.scrollTo(0, 0); };
  const pop = () => { setRoute((r) => r.slice(0, -1)); window.scrollTo(0, 0); };

  useEffect(() => {
    const started = Date.now();
    loadLevel().then((lv) => {
      setLevel(lv);
      const wait = Math.max(0, 2200 - (Date.now() - started));
      setTimeout(() => setScreen((s) => (s === "splash" ? (lv ? "home" : "level") : s)), wait);
    });
  }, []);

  // Кнопка «Назад» Telegram
  useEffect(() => {
    const back = tg?.BackButton;
    if (!back) return;
    const canGoBack = section || (screen === "level" && level);
    const onBack = () => (section ? pop() : setScreen("home"));
    if (canGoBack) { back.show(); back.onClick(onBack); } else back.hide();
    return () => back.offClick(onBack);
  }, [screen, route, level]);

  if (screen === "splash") return <Splash onSkip={() => setScreen(level ? "home" : "level")} />;
  if (screen === "level")
    return (
      <LevelPick
        current={level}
        onPick={(id) => { saveLevel(id); setLevel(id); setScreen("home"); tg?.HapticFeedback?.notificationOccurred?.("success"); }}
      />
    );
  if (section === "bank") {
    const sub = route[1];
    if (sub === "spravka") return <Spravka />;
    if (typeof sub === "number") return <BankNumber num={sub} />;
    return <BankHome go={push} />;
  }
  if (section === "build") {
    if (route[1] === "run") return <VariantRun back={pop} />;
    return <Builder level={level} go={push} />;
  }
  if (section === "demo") {
    if (route[1] === "run") return <VariantRun back={pop} store={DEMO_KEY} again="К демоверсиям" />;
    const vn = /^v(\d+)$/.exec(route[1] || "");
    if (vn) return <VariantRun key={vn[1]} back={pop} store={varKey(vn[1])} again="К вариантам" keep />;
    return <DemoHome go={push} />;
  }
  if (section) return <Section s={SECTIONS.find((x) => x.id === section)} onBack={() => setSection(null)} />;
  return <Home level={level} onLevel={() => setScreen("level")} onOpen={(id) => { haptic(); setSection(id); }} />;
}

function Splash({ onSkip }) {
  return (
    <main className="splash" onClick={onSkip}>
      <Student />
      <h1 className="splash-title">31 из 31</h1>
      <p className="splash-sub">ОГЭ по математике на максимальный балл</p>
    </main>
  );
}

function LevelPick({ current, onPick }) {
  const [picked, setPicked] = useState(current);
  const name = tg?.initDataUnsafe?.user?.first_name;
  return (
    <main className="page">
      <h1 className="h1">{name ? `${name}, с чего начнём?` : "С чего начнём?"}</h1>
      <p className="lead">Выбери свой уровень подготовки. От него зависят уроки с ИИ-учителем. Поменять можно в любой момент.</p>
      <ul className="levels" role="radiogroup">
        {LEVELS.map((l) => (
          <li key={l.id}>
            <button
              role="radio"
              aria-checked={picked === l.id}
              className={"level" + (picked === l.id ? " is-picked" : "")}
              onClick={() => { haptic(); setPicked(l.id); }}
            >
              <Meter n={l.id} />
              <span className="level-text">
                <span className="level-title">{l.title}</span>
                <span className="level-about">{l.about}</span>
                <span className="level-goal">{l.goal}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button className="test-later" disabled>Определить уровень тестом (30 минут) — скоро</button>
      <div className="sticky">
        <button className="cta" disabled={!picked} onClick={() => onPick(picked)}>
          {picked ? "Сохранить уровень" : "Выбери уровень"}
        </button>
      </div>
    </main>
  );
}

function Meter({ n }) {
  return (
    <span className="meter" aria-label={`Уровень ${n} из 5`}>
      {[1, 2, 3, 4, 5].map((i) => <span key={i} className={i <= n ? "on" : ""} />)}
    </span>
  );
}

function Home({ level, onLevel, onOpen }) {
  const lv = LEVELS.find((l) => l.id === level);
  return (
    <main className="page">
      <header className="home-head">
        <h1 className="h1">Готовимся к ОГЭ</h1>
        <button className="level-chip" onClick={onLevel}>
          <Meter n={level} />
          <span>{lv?.title}</span>
        </button>
      </header>
      <ul className="sections">
        {SECTIONS.map((s) => (
          <li key={s.id}>
            <button className={"section section-" + s.id} onClick={() => onOpen(s.id)}>
              <Icon name={s.icon} />
              <span className="section-text">
                <span className="section-title">{s.title}</span>
                <span className="section-about">{s.about}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}

function Section({ s, onBack }) {
  return (
    <main className="page">
      <Icon name={s.icon} big />
      <h1 className="h1">{s.title}</h1>
      <p className="lead">Раздел готовится. Скоро здесь появится: {s.about.toLowerCase()}</p>
      <button className="ghost" onClick={onBack}>На главную</button>
    </main>
  );
}

function Icon({ name, big }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round" };
  const paths = {
    lesson: (<><path {...p} d="M8 34V10h20a6 6 0 016 6v18" /><path {...p} d="M8 34h26" /><path {...p} d="M14 18h12M14 24h8" /><circle {...p} cx="34" cy="10" r="4" /></>),
    bank: (<><rect {...p} x="8" y="8" width="28" height="28" rx="3" /><path {...p} d="M8 17h28M8 26h28M17 8v28M26 8v28" /></>),
    demo: (<><path {...p} d="M12 6h16l6 6v26H12z" /><path {...p} d="M28 6v6h6" /><path {...p} d="M17 24l4 4 8-9" /></>),
    build: (<><path {...p} d="M10 30l14-14 4 4-14 14H10z" /><path {...p} d="M27 9l2-4 2 4 4 2-4 2-2 4-2-4-4-2z" /></>),
  };
  return <svg className={"icon" + (big ? " icon-big" : "")} viewBox="0 0 44 44" aria-hidden="true">{paths[name]}</svg>;
}
