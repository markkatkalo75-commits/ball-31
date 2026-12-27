"""Собирает готовые тренировочные варианты ОГЭ из открытого банка ФИПИ.

Структура каждого варианта — как в демоверсии 2027: задания 1–5 на одном сюжете,
затем по одному заданию 6–25. Задания не повторяются между вариантами,
типы заданий каждого номера распределены по вариантам пропорционально банку.

    python3 tools/make_variants.py            # 30 вариантов
    python3 tools/make_variants.py 20         # другое количество
"""
import json
import random
import sys
from collections import defaultdict
from pathlib import Path

BANK = Path(__file__).resolve().parent.parent / "webapp" / "public" / "bank"
NUMS = list(range(6, 26))
SEED = 2027


def load(n):
    d = json.loads((BANK / "n" / f"{n}.json").read_text())
    d["tasks"] = [t for t in d["tasks"] if not t["id"].startswith("demo")]
    return d


def allocate(counts, k):
    """Сколько вариантов получит каждый тип: пропорционально банку, методом наибольших остатков."""
    total = sum(counts.values())
    raw = {t: k * c / total for t, c in counts.items()}
    out = {t: min(int(r), counts[t]) for t, r in raw.items()}
    for t in sorted(raw, key=lambda t: raw[t] - int(raw[t]), reverse=True):
        if sum(out.values()) >= k:
            break
        if out[t] < counts[t]:
            out[t] += 1
    while sum(out.values()) < k:  # если у какого-то типа не хватило заданий
        t = max(counts, key=lambda t: counts[t] - out[t])
        out[t] += 1
    return out


def pick_number(d, k, rng):
    by_type = defaultdict(list)
    for t in d["tasks"]:
        by_type[t["type"]].append(t)
    for lst in by_type.values():
        rng.shuffle(lst)
    plan = [t for t, c in allocate({t: len(v) for t, v in by_type.items()}, k).items() for _ in range(c)]
    rng.shuffle(plan)
    return [by_type[t].pop() for t in plan]


def pick_practice(d, k, rng):
    groups = defaultdict(list)
    for t in d["tasks"]:
        if t.get("ctx") and t["ctx"] in d["contexts"]:
            groups[t["ctx"]].append(t)
    groups = {c: g for c, g in groups.items() if len(g) >= 5}
    by_type = defaultdict(list)
    for c, g in groups.items():
        by_type[g[0]["type"]].append(c)
    for lst in by_type.values():
        rng.shuffle(lst)
    # Сначала по одному сюжету каждого типа, потом добираем по кругу — так сюжеты разнообразнее.
    chosen = []
    while len(chosen) < k and any(by_type.values()):
        for tp in sorted(by_type, key=lambda tp: len(by_type[tp])):
            if by_type[tp] and len(chosen) < k:
                chosen.append(by_type[tp].pop())
    rng.shuffle(chosen)
    out = []
    for c in chosen:
        g = groups[c]
        # в банке варианты одной позиции идут подряд: делим сюжет на 5 частей и берём по одному
        slots = []
        for s in range(5):
            part = g[s * len(g) // 5:(s + 1) * len(g) // 5]
            slots.append({"id": rng.choice(part)["id"], "num": 1, "slot": s + 1})
        out.append({"ctx": c, "type": g[0]["type"], "tasks": slots})
    return out


def main(k):
    rng = random.Random(SEED)
    practice = pick_practice(load(1), k, rng)
    if len(practice) < k:
        sys.exit(f"сюжетов для 1–5 хватает только на {len(practice)} вариантов")
    per_num = {n: pick_number(load(n), k, rng) for n in NUMS}
    variants = []
    for i in range(k):
        tasks = practice[i]["tasks"] + [{"id": per_num[n][i]["id"], "num": n} for n in NUMS]
        variants.append({"n": i + 1, "plot": practice[i]["type"], "ctx": practice[i]["ctx"], "tasks": tasks})
    (BANK / "variants.json").write_text(json.dumps({"source": "Открытый банк ФИПИ", "variants": variants}, ensure_ascii=False, separators=(",", ":")))
    print(f"вариантов: {k}, заданий: {sum(len(v['tasks']) for v in variants)}")


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 30)
