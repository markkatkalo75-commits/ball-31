// Проверка initData Mini App без токена бота:
// https://core.telegram.org/bots/webapps#validating-data-for-third-party-use
const TELEGRAM_KEY = "e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d";
const MAX_AGE = 24 * 3600; // секунд

const fromHex = (s) => Uint8Array.from(s.match(/../g), (x) => parseInt(x, 16));
const fromBase64Url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

// Возвращает id ученика строкой или null, если подпись неверна или устарела
export async function verifyInitData(initData, botId, keyHex = TELEGRAM_KEY, now = Date.now()) {
  if (!botId || typeof initData !== "string") return null;
  try {
    const p = new URLSearchParams(initData);
    const signature = fromBase64Url(p.get("signature") || "");
    p.delete("signature");
    p.delete("hash");
    const fields = [...p].map(([k, v]) => `${k}=${v}`).sort();
    const data = new TextEncoder().encode(`${botId}:WebAppData\n${fields.join("\n")}`);
    const key = await crypto.subtle.importKey("raw", fromHex(keyHex), { name: "Ed25519" }, false, ["verify"]);
    if (!(await crypto.subtle.verify({ name: "Ed25519" }, key, signature, data))) return null;
    const age = now / 1000 - Number(p.get("auth_date"));
    if (!(age < MAX_AGE)) return null;
    const id = JSON.parse(p.get("user"))?.id;
    return id ? String(id) : null;
  } catch {
    return null;
  }
}
