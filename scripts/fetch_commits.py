import json, os, time, datetime, urllib.request, urllib.error
TOKEN = os.environ.get("GITHUB_TOKEN", "")
STICHTAG = datetime.date.today().isoformat()

def commits_52w(repo):
    for _ in range(8):
        req = urllib.request.Request(
            f"https://api.github.com/repos/{repo}/stats/commit_activity",
            headers={"Accept": "application/vnd.github+json",
                     "Authorization": f"Bearer {TOKEN}",
                     "User-Agent": "krypto2030-devstats"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                status, body = r.status, r.read()
        except urllib.error.HTTPError as e:
            return None, f"HTTP {e.code}"
        if status == 200 and body:
            weeks = json.loads(body)
            if isinstance(weeks, list) and weeks:
                return sum(w.get("total", 0) for w in weeks[-52:]), "ok"
        time.sleep(15)
    return None, "nicht fertig (202)"

rows = []
for line in open("repos.txt"):
    if not line.strip() or line.startswith("#"):
        continue
    ticker, repo = line.split()
    n, info = commits_52w(repo)
    rows.append({"ticker": ticker, "repo": repo, "commits_12m": n, "status": info})
    print(ticker, repo, n, info)
    time.sleep(2)

out = {"stichtag": STICHTAG,
       "quelle": "GitHub stats/commit_activity, Summe 52 Wochen",
       "werte": rows}
os.makedirs("data/history", exist_ok=True)
for p in ("data/commits.json", f"data/history/{STICHTAG}.json"):
    json.dump(out, open(p, "w"), indent=2)
