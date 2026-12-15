"""Решает задания части 1 банка ФИПИ через Claude (Message Batches, скидка 50%).

Каждое задание решается двумя независимыми запросами. Ответ записывается
в webapp/public/bank/n/*.json только если оба решения совпали; спорные
задания остаются с самопроверкой «Я решил».

Запуск (нужен ANTHROPIC_API_KEY в переменных окружения):
    python3 tools/ai_answers.py submit      # отправить батч
    python3 tools/ai_answers.py status      # проверить готовность
    python3 tools/ai_answers.py apply       # забрать результаты и записать ответы
    python3 tools/ai_answers.py submit --demo   # пробный прогон на демоверсии (ответы известны)
"""
import base64
import json
import re
import sys
from pathlib import Path

import anthropic

ROOT = Path(__file__).resolve().parent.parent
BANK = ROOT / "webapp" / "public" / "bank"
STATE = ROOT / "tools" / "ai_answers_state.json"
MODEL = "claude-opus-5-5"
PART1 = [1] + list(range(6, 20))
RUNS = 2

PROMPT = """Это задание из открытого банка ОГЭ по математике (часть 1, краткий ответ).{ctx}
Реши его внимательно. В последней строке напиши ответ строго в формате ОГЭ:
ОТВЕТ: <ответ>
Правила записи ответа: только число или последовательность цифр, без единиц измерения и пробелов;
десятичная дробь через запятую (например 2,5); обыкновенные дроби переводи в десятичные;
если надо выбрать номера утверждений или вариантов — цифры подряд в порядке возрастания (например 13);
в заданиях на соответствие — цифры в порядке букв А, Б, В (например 312).
Если ответ получить нельзя (не видно условия или рисунка), напиши: ОТВЕТ: ?"""

CTX_NOTE = "\nПервая картинка — общее условие (текст и рисунок) для заданий 1–5, вторая — само задание."


def img_block(rel):
    data = base64.standard_b64encode((BANK / "img" / rel).read_bytes()).decode()
    return {"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": data}}


def load():
    return {n: json.loads((BANK / "n" / f"{n}.json").read_text()) for n in PART1}


def tasks(demo):
    for n, d in load().items():
        for t in d["tasks"]:
            is_demo = t["id"].startswith("demo")
            if demo != is_demo:
                continue
            if not demo and t.get("answer"):
                continue
            ctx_img = d["contexts"].get(t["ctx"]) if t.get("ctx") else None
            yield t, ctx_img


def request(t, ctx_img, run):
    content = []
    if ctx_img:
        content.append(img_block(ctx_img))
    content.append(img_block(t["img"]))
    content.append({"type": "text", "text": PROMPT.format(ctx=CTX_NOTE if ctx_img else "")})
    return {
        "custom_id": f"{run}__{t['id']}",
        "params": {
            "model": MODEL,
            "max_tokens": 16000,
            "thinking": {"type": "adaptive"},
            "output_config": {"effort": "medium"},
            "messages": [{"role": "user", "content": content}],
        },
    }


def submit(demo):
    client = anthropic.Anthropic()
    reqs = [request(t, c, r) for t, c in tasks(demo) for r in range(RUNS)]
    print(f"заданий: {len(reqs) // RUNS}, запросов: {len(reqs)}")
    ids = []
    for i in range(0, len(reqs), 2000):  # держим каждый батч заметно меньше лимита 256 МБ
        b = client.messages.batches.create(requests=reqs[i:i + 2000])
        ids.append(b.id)
        print("батч", b.id)
    STATE.write_text(json.dumps({"batches": ids, "demo": demo}, indent=1))


def status():
    client = anthropic.Anthropic()
    for bid in json.loads(STATE.read_text())["batches"]:
        b = client.messages.batches.retrieve(bid)
        print(bid, b.processing_status, b.request_counts)


def norm(s):
    s = s.strip().replace(" ", "").replace(".", ",").replace("−", "-").replace("–", "-")
    return s.rstrip(",")


def parse(msg):
    text = "".join(b.text for b in msg.content if b.type == "text")
    m = re.findall(r"ОТВЕТ:\s*([^\n]+)", text)
    if not m:
        return None
    a = norm(m[-1].strip("*`$ "))
    return a if re.fullmatch(r"-?\d+(,\d+)?", a) else None


def apply():
    client = anthropic.Anthropic()
    st = json.loads(STATE.read_text())
    got = {}
    for bid in st["batches"]:
        for r in client.messages.batches.results(bid):
            run, tid = r.custom_id.split("__", 1)
            ans = None
            if r.result.type == "succeeded" and r.result.message.stop_reason == "end_turn":
                ans = parse(r.result.message)
            got.setdefault(tid, {})[run] = ans

    agreed = {tid: v["0"] for tid, v in got.items() if v.get("0") and v.get("0") == v.get("1")}
    print(f"решено: {len(got)}, совпало: {len(agreed)}, спорных: {len(got) - len(agreed)}")

    data = load()
    if st["demo"]:
        ok = bad = 0
        for d in data.values():
            for t in d["tasks"]:
                if t["id"] in got:
                    a = agreed.get(t["id"])
                    right = a is not None and a in [norm(x) for x in t["answer"]]
                    ok += right
                    bad += a is not None and not right
                    print(t["id"], t["answer"], got[t["id"]], "OK" if right else "")
        print(f"демо: верно {ok}, неверно {bad}")
        return

    for n, d in data.items():
        changed = False
        for t in d["tasks"]:
            if t["id"] in agreed and not t.get("answer"):
                t["answer"] = [agreed[t["id"]]]
                t["ai"] = True
                changed = True
        if changed:
            (BANK / "n" / f"{n}.json").write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")))
    print("ответы записаны")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "status"
    {"submit": lambda: submit("--demo" in sys.argv), "status": status, "apply": apply}[cmd]()
