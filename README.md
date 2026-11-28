# krypto2030-devstats

Misst monatlich die Entwickleraktivität (Commits der letzten 12 Monate) der Krypto-2030-Coins
und zeigt sie zusammen mit aktuellen Kursen in einer kleinen Web-App fürs iPhone.

## Aufbau

| Pfad | Zweck |
|---|---|
| `repos.txt` | Liste der Coins: Ticker und GitHub-Repo |
| `scripts/fetch_commits.py` | zählt die Commits je Repo |
| `.github/workflows/devstats.yml` | startet die Zählung am 14. jedes Monats und speichert sie in `data/` |
| `data/commits.json`, `data/history/` | aktueller Stand und alle bisherigen Monatsläufe |
| `app/` | die Web-App (HTML, CSS, JavaScript, Icons) |
| `scripts/build_site.py` | baut aus `app/` und `data/` die fertige Seite in `_site/` |
| `.github/workflows/pages.yml` | veröffentlicht die App auf GitHub Pages, nach jeder Änderung und jedem Monatslauf |

Die Kurse lädt die App beim Öffnen direkt von CoinGecko (ohne Zugangsschlüssel).
Ein neuer Coin in `repos.txt` braucht für den Kurs eine Zeile in `COINS` in `app/app.js`.

## App lokal ansehen

```bash
python scripts/build_site.py
python -m http.server -d _site 8000   # dann http://localhost:8000 öffnen
```

## Aufs iPhone

1. Einmalig: GitHub → Settings → Pages → Source: **GitHub Actions**.
2. Die Adresse der Seite (steht dort, z. B. `https://<name>.github.io/krypto2030-devstats/`) in Safari öffnen.
3. Teilen → **Zum Home-Bildschirm**.

Hinweis: Commits sind nur ein Indikator für Aktivität. Keine Anlageberatung.
