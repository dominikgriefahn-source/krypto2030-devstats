import json, os, re, time, datetime, urllib.request, urllib.error
TOKEN = os.environ.get("GITHUB_TOKEN", "")
HEUTE = datetime.date.today()
SEIT = (HEUTE - datetime.timedelta(days=365)).isoformat() + "T00:00:00Z"

def get(url):
    req = urllib.request.Request(url, headers={
        "Accept": "application/vnd.github+json",
        "Authorization": f"Bearer {TOKEN}",
        "User-Agent": "krypto2030-devstats"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.status, r.headers, r.read()

def zaehlen(repo):
    try:
        status, headers, body = get(
            f"https://api.github.com/repos/{repo}/commits?since={SEIT}&per_page=1")
    except urllib.error.HTTPError as e:
        return None, f"HTTP {e.code}"
    link = headers.get("Link", "")
    m = re.search(r'[?&]page=(\d+)>; rel="last"', link)
    if m:
        return int(m.group(1)), "ok"
    return len(json.loads(body)), "ok"

rows = []
for line in open("repos.txt"):
    if not line.strip() or line.startswith("#"):
        continue
    ticker, repo = line.split()
    n, info = zaehlen(repo)
    rows.append({"ticker": ticker, "repo": repo, "commits_12m": n, "status": info})
    print(ticker, repo, n, info)
    time.sleep(1)

out = {"stichtag": HEUTE.isoformat(),
       "quelle": "GitHub commits?since=-365 Tage (Standard-Branch), Anzahl",
       "werte": rows}
os.makedirs("data/history", exist_ok=True)
for p in ("data/commits.json", f"data/history/{HEUTE.isoformat()}.json"):
    json.dump(out, open(p, "w"), indent=2)
