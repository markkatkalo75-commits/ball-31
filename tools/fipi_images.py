#!/usr/bin/env python3
"""Докачивает картинки к заданиям банка ОГЭ (математика) по уже скачанным страницам
~/Movies/oge-bank-matematika/raw/*.html. Ждёт, пока oge.fipi.ru станет доступен (российский VPN),
качает картинки в ~/Movies/oge-bank-matematika/docs/ и собирает ~/Movies/oge-bank-images.zip.
Можно запускать повторно: уже скачанное пропускается."""
import os, re, ssl, time, urllib.request, zipfile, glob

ROOT = os.path.expanduser("~/Movies/oge-bank-matematika")
RAW = os.path.join(ROOT, "raw")
DOCS = os.path.join(ROOT, "docs")
BASE = "https://oge.fipi.ru/"
UA = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Safari/605.1.15"}
CTX = ssl.create_default_context()

def get(url, timeout=20):
    global CTX
    for i in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout, context=CTX) as r:
                return r.read()
        except ssl.SSLCertVerificationError:
            CTX = ssl._create_unverified_context()
        except Exception as e:
            print("ошибка", url[-60:], e, flush=True); time.sleep(2 * (i + 1))
    return None

paths = set()
for f in glob.glob(os.path.join(RAW, "*.html")):
    s = open(f, "rb").read().decode("cp1251", "replace")
    paths.update(re.findall(r"docs/DE0E276E497AB3784C3FC4CC20248DC0/questions/[A-Za-z0-9_/.\-]+\.(?:png|gif|jpg|jpeg|svg)", s))
    # картинки к общим текстам практических заданий 1–5
    for b in re.split(r'<div class="qblock', s):
        loc = re.search(r"files_abs_location='([^']+)'", b)
        if loc:
            paths.update(loc.group(1) + n for n in re.findall(r"ShowPicture\(['\"]([^'\"]+)['\"]", b))
paths = sorted(paths)
print("картинок в заданиях:", len(paths), flush=True)
if not paths:
    raise SystemExit("Не нашёл страниц в " + RAW)

t0 = time.time()
while not get(BASE + paths[0], timeout=15):
    if time.time() - t0 > 40 * 60:
        raise SystemExit("Банк не открылся за 40 минут. Включён ли российский VPN?")
    print("oge.fipi.ru недоступен, жду 30 с (включите российский VPN)", flush=True); time.sleep(30)

ok = 0
for i, p in enumerate(paths):
    dst = os.path.join(ROOT, p)
    if os.path.exists(dst): ok += 1; continue
    data = get(BASE + p)
    if data:
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        open(dst, "wb").write(data); ok += 1
    if i % 100 == 0: print(f"{i}/{len(paths)}", flush=True)
    time.sleep(0.25)

z = os.path.expanduser("~/Movies/oge-bank-images.zip")
with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as zf:
    for root, _, files in os.walk(DOCS):
        for f in files:
            full = os.path.join(root, f); zf.write(full, os.path.relpath(full, ROOT))
print(f"ГОТОВО: {ok} из {len(paths)} картинок. Архив: {z}", flush=True)
