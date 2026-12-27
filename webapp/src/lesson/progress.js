// Прогресс уроков: { id урока: { step, right, best } }. Хранится на устройстве и в облаке Telegram.
import { steps } from "./lessons.js";

const KEY = "oge_lessons";
const cloud = () => window.Telegram?.WebApp?.CloudStorage;

const parse = (s) => {
  try { const v = JSON.parse(s); return v && typeof v === "object" ? v : {}; } catch { return {}; }
};

export const loadLocal = () => parse(localStorage.getItem(KEY));

// Объединяем устройства: по каждому уроку берём, где ученик прошёл дальше
export function merge(a, b) {
  const out = { ...a };
  for (const [id, p] of Object.entries(b)) {
    const q = out[id];
    if (!q) { out[id] = p; continue; }
    const best = Math.max(p.best ?? -1, q.best ?? -1);
    const ahead = p.step > q.step ? p : q;
    out[id] = { ...ahead, ...(best >= 0 ? { best } : {}) };
  }
  return out;
}

export function syncProgress() {
  return new Promise((resolve) => {
    const local = loadLocal();
    const cs = cloud();
    if (!cs?.getItem) return resolve(local);
    try {
      cs.getItem(KEY, (err, v) => {
        const all = err ? local : merge(loadLocal(), parse(v));
        localStorage.setItem(KEY, JSON.stringify(all));
        resolve(all);
      });
    } catch { resolve(local); }
  });
}

export function saveProgress(id, patch) {
  const all = loadLocal();
  all[id] = { ...all[id], ...patch };
  const s = JSON.stringify(all);
  localStorage.setItem(KEY, s);
  try { cloud()?.setItem?.(KEY, s); } catch { /* вне Telegram */ }
}

export const isDone = (p) => p?.best !== undefined;
export const isStarted = (l, p) => p?.step > 0 && p.step < steps(l).length;
