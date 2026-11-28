"""Baut die Web-App für GitHub Pages im Ordner _site/.

Kopiert die App-Dateien aus app/ und die aktuellen Daten aus data/ und fasst
alle Monatsläufe aus data/history/ in einer Datei data/history.json zusammen.

Lokal ausprobieren:
    python scripts/build_site.py
    python -m http.server -d _site 8000   ->  http://localhost:8000
"""
import json
import pathlib
import shutil

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = ROOT / "_site"

if SITE.exists():
    shutil.rmtree(SITE)
shutil.copytree(ROOT / "app", SITE)

(SITE / "data").mkdir()
shutil.copy(ROOT / "data" / "commits.json", SITE / "data" / "commits.json")

history = [json.loads(p.read_text(encoding="utf-8"))
           for p in sorted((ROOT / "data" / "history").glob("*.json"))]
(SITE / "data" / "history.json").write_text(
    json.dumps(history, ensure_ascii=False), encoding="utf-8")

print(f"_site gebaut: {len(history)} Monatsläufe")
