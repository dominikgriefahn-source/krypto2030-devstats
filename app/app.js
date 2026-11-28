// Krypto Devstats – kleine Web-App fürs iPhone.
// Liest die Commit-Zahlen aus diesem Repo (data/…) und die Kurse live von CoinGecko.
'use strict';

// Zuordnung Ticker (wie in repos.txt) -> Anzeigename und CoinGecko-ID für die Kurse.
// Neuer Coin in repos.txt? Hier eine Zeile ergänzen, damit auch der Kurs erscheint.
const COINS = {
  BTC:  { name: 'Bitcoin',         cg: 'bitcoin' },
  ETH:  { name: 'Ethereum',        cg: 'ethereum' },
  SOL:  { name: 'Solana',          cg: 'solana' },
  NEAR: { name: 'NEAR Protocol',   cg: 'near' },
  SUI:  { name: 'Sui',             cg: 'sui' },
  AVAX: { name: 'Avalanche',       cg: 'avalanche-2' },
  GRAM: { name: 'Toncoin (TON)',   cg: 'the-open-network' },
  XRP:  { name: 'XRP',             cg: 'ripple' },
  LINK: { name: 'Chainlink',       cg: 'chainlink' },
  TRX:  { name: 'TRON',            cg: 'tron' },
  UNI:  { name: 'Uniswap',         cg: 'uniswap' },
  LDO:  { name: 'Lido DAO',        cg: 'lido-dao' },
  POL:  { name: 'Polygon',         cg: 'polygon-ecosystem-token' },
  XLM:  { name: 'Stellar',         cg: 'stellar' },
  FET:  { name: 'Fetch.ai (ASI)',  cg: 'fetch-ai' },
  ADA:  { name: 'Cardano',         cg: 'cardano' },
  DOT:  { name: 'Polkadot',        cg: 'polkadot' },
  ALGO: { name: 'Algorand',        cg: 'algorand' },
  DOGE: { name: 'Dogecoin',        cg: 'dogecoin' },
  LTC:  { name: 'Litecoin',        cg: 'litecoin' },
  ETC:  { name: 'Ethereum Classic', cg: 'ethereum-classic' },
};

const PRICE_CACHE_KEY = 'devstats.prices.v1';
const PRICE_MAX_AGE_MS = 5 * 60 * 1000; // Kurse höchstens alle 5 Minuten neu laden

const state = { stats: null, history: [], prices: {}, pricesAt: null, sort: 'commits' };

// ---------- Formatierung ----------
const nf0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const fmtInt = (n) => nf0.format(n);
function fmtEUR(v) {
  if (v == null) return '–';
  const digits = v >= 100 ? 0 : v >= 1 ? 2 : v >= 0.01 ? 4 : 6;
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
}
function fmtPct(v, digits = 1) {
  if (v == null || !isFinite(v)) return '–';
  const s = v > 0 ? '+' : v < 0 ? '−' : '±';
  return s + Math.abs(v).toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits }) + ' %';
}
const cls = (v) => (v == null || v === 0 ? 'muted' : v > 0 ? 'pos' : 'neg');
function fmtDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}
function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

// ---------- Daten laden ----------
async function fetchJSON(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
}

async function loadStats() {
  const [stats, history] = await Promise.all([
    fetchJSON('data/commits.json'),
    fetchJSON('data/history.json').catch(() => []),
  ]);
  state.stats = stats;
  state.history = (Array.isArray(history) ? history : []).sort((a, b) => a.stichtag.localeCompare(b.stichtag));
}

function readPriceCache() {
  try {
    const c = JSON.parse(localStorage.getItem(PRICE_CACHE_KEY) || 'null');
    if (c && c.at && c.prices) return c;
  } catch (_) { /* privater Modus o. Ä. */ }
  return null;
}

async function loadPrices(force = false) {
  const cached = readPriceCache();
  if (cached) { state.prices = cached.prices; state.pricesAt = cached.at; }
  if (!force && cached && Date.now() - cached.at < PRICE_MAX_AGE_MS) return;

  const ids = Object.values(COINS).map((c) => c.cg).join(',');
  const url = 'https://api.coingecko.com/api/v3/coins/markets?vs_currency=eur'
    + `&ids=${ids}&sparkline=true&price_change_percentage=24h,7d,30d&per_page=100`;
  const rows = await fetchJSON(url);
  const prices = {};
  for (const r of rows) {
    prices[r.id] = {
      price: r.current_price,
      ch24: r.price_change_percentage_24h_in_currency ?? r.price_change_percentage_24h,
      ch7: r.price_change_percentage_7d_in_currency,
      ch30: r.price_change_percentage_30d_in_currency,
      // stündliche Kurse der letzten 7 Tage, auf ~84 Punkte ausgedünnt (spart Speicher)
      spark: (r.sparkline_in_7d?.price || []).filter((_, i) => i % 2 === 0),
    };
  }
  state.prices = prices;
  state.pricesAt = Date.now();
  try { localStorage.setItem(PRICE_CACHE_KEY, JSON.stringify({ at: state.pricesAt, prices })); } catch (_) {}
}

// ---------- Auswertung ----------
// Trend: Vergleich mit dem letzten früheren Lauf, der mit derselben Methode gezählt wurde.
function previousSnapshot() {
  const cur = state.stats;
  const older = state.history.filter((h) => h.stichtag < cur.stichtag && h.quelle === cur.quelle);
  return older.length ? older[older.length - 1] : null;
}

function buildRows() {
  const prev = previousSnapshot();
  const prevMap = new Map((prev?.werte || []).map((w) => [w.ticker, w.commits_12m]));
  return state.stats.werte.map((w) => {
    const meta = COINS[w.ticker] || { name: w.repo, cg: null };
    const p = meta.cg ? state.prices[meta.cg] : null;
    const before = prevMap.get(w.ticker);
    const ok = w.status === 'ok' && w.commits_12m != null;
    const trend = ok && before ? ((w.commits_12m - before) / before) * 100 : null;
    return { ...w, ok, name: meta.name, cg: meta.cg, p, trend };
  });
}

function sortRows(rows) {
  const by = {
    commits: (a, b) => (b.commits_12m ?? -1) - (a.commits_12m ?? -1),
    trend: (a, b) => (b.trend ?? -Infinity) - (a.trend ?? -Infinity),
    change24h: (a, b) => (b.p?.ch24 ?? -Infinity) - (a.p?.ch24 ?? -Infinity),
    name: (a, b) => a.ticker.localeCompare(b.ticker),
  }[state.sort];
  return rows.slice().sort(by);
}

// ---------- Anzeige ----------
function renderMeta() {
  const parts = [`Commits: Stand ${fmtDate(state.stats.stichtag)}`];
  if (state.pricesAt) {
    const t = new Date(state.pricesAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    const d = new Date(state.pricesAt).toDateString() === new Date().toDateString() ? '' : new Date(state.pricesAt).toLocaleDateString('de-DE') + ' ';
    parts.push(`Kurse: ${d}${t} Uhr`);
  }
  document.getElementById('meta').textContent = parts.join(' · ');
}

function renderSummary(rows) {
  const box = document.getElementById('summary');
  box.replaceChildren();
  const ok = rows.filter((r) => r.ok);
  const total = ok.reduce((s, r) => s + r.commits_12m, 0);
  const top = ok.slice().sort((a, b) => b.commits_12m - a.commits_12m)[0];
  const withTrend = ok.filter((r) => r.trend != null);
  const avgTrend = withTrend.length ? withTrend.reduce((s, r) => s + r.trend, 0) / withTrend.length : null;
  const tiles = [
    ['Commits', fmtInt(total), ''],
    ['Top-Projekt', top ? top.ticker : '–', ''],
    ['Ø Trend', fmtPct(avgTrend), cls(avgTrend)],
  ];
  for (const [lbl, val, c] of tiles) {
    const t = el('div', 'tile');
    t.append(el('div', 'lbl', lbl), el('div', 'val ' + c, val));
    box.append(t);
  }
}

function renderList() {
  const rows = buildRows();
  renderSummary(rows);
  const max = Math.max(1, ...rows.map((r) => r.commits_12m || 0));
  const list = document.getElementById('list');
  list.replaceChildren();

  sortRows(rows).forEach((r, i) => {
    const li = el('li', 'row');
    li.tabIndex = 0;
    li.setAttribute('role', 'button');
    li.setAttribute('aria-label', `${r.name}, Details öffnen`);

    const mid = el('div', 'mid');
    const nameLine = el('div', 'name-line');
    nameLine.append(el('span', 'ticker', r.ticker), el('span', 'cname', r.name));
    const barLine = el('div', 'bar-line');
    const bar = el('div', 'bar');
    const fill = el('span');
    fill.style.width = (r.ok ? (r.commits_12m / max) * 100 : 0) + '%';
    bar.append(fill);
    const commits = el('span', 'commits', r.ok ? fmtInt(r.commits_12m) : 'n. v.');
    barLine.append(bar, commits);
    mid.append(nameLine, barLine);
    if (r.trend != null) {
      const tr = el('div', 'trend ' + cls(Math.round(r.trend * 10)), 'Aktivität ' + fmtPct(r.trend));
      mid.append(tr);
    }

    const right = el('div', 'right');
    right.append(el('div', 'price', fmtEUR(r.p?.price)));
    right.append(el('div', 'chg ' + cls(r.p?.ch24), fmtPct(r.p?.ch24)));

    li.append(el('span', 'rank', String(i + 1)), mid, right);
    li.addEventListener('click', () => openDetail(r));
    li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r); } });
    list.append(li);
  });
  renderMeta();
}

function sparkline(values) {
  const NS = 'http://www.w3.org/2000/svg';
  const W = 300, H = 90, pad = 4;
  const min = Math.min(...values), max = Math.max(...values);
  const x = (i) => (i / (values.length - 1)) * W;
  const y = (v) => H - pad - ((v - min) / (max - min || 1)) * (H - 2 * pad);
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  const up = values[values.length - 1] >= values[0];
  const color = getComputedStyle(document.documentElement).getPropertyValue(up ? '--pos' : '--neg');

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Kursverlauf der letzten 7 Tage');
  const area = document.createElementNS(NS, 'path');
  area.setAttribute('d', `M0,${H} L${pts.join(' L')} L${W},${H} Z`);
  area.setAttribute('fill', color);
  area.setAttribute('fill-opacity', '0.12');
  const line = document.createElementNS(NS, 'polyline');
  line.setAttribute('points', pts.join(' '));
  line.setAttribute('fill', 'none');
  line.setAttribute('stroke', color);
  line.setAttribute('stroke-width', '2');
  line.setAttribute('vector-effect', 'non-scaling-stroke');
  line.setAttribute('stroke-linejoin', 'round');
  svg.append(area, line);
  return svg;
}

function openDetail(r) {
  const $ = (id) => document.getElementById(id);
  $('d-ticker').textContent = r.ticker;
  $('d-name').textContent = r.name;
  $('d-price').textContent = fmtEUR(r.p?.price);

  const chips = $('d-changes');
  chips.replaceChildren();
  for (const [lbl, v] of [['24 h', r.p?.ch24], ['7 T', r.p?.ch7], ['30 T', r.p?.ch30]]) {
    const c = el('span', 'chip');
    c.append(el('b', null, lbl), el('span', cls(v), fmtPct(v)));
    chips.append(c);
  }
  const spark = $('d-spark');
  spark.replaceChildren();
  if (r.p?.spark?.length > 1) {
    spark.append(sparkline(r.p.spark));
    $('d-spark-hint').textContent = 'Verlauf der letzten 7 Tage';
  } else {
    $('d-spark-hint').textContent = r.cg ? 'Kein Kursverlauf verfügbar.' : 'Für diesen Coin ist keine Kursquelle hinterlegt.';
  }

  $('d-commits').textContent = r.ok ? fmtInt(r.commits_12m) : 'nicht verfügbar';

  // Verlauf aller Monatsläufe (ältere Läufe mit anderer Zählmethode werden blasser dargestellt)
  const hist = $('d-history');
  hist.replaceChildren();
  const snaps = state.history.length ? state.history : [state.stats];
  const series = snaps.map((h) => ({ h, w: h.werte.find((x) => x.ticker === r.ticker) })).filter((s) => s.w);
  const hmax = Math.max(1, ...series.map((s) => s.w.commits_12m || 0));
  for (const { h, w } of series) {
    const row = el('div', 'h-row' + (h.quelle !== state.stats.quelle ? ' other' : ''));
    const bar = el('div', 'bar');
    const fill = el('span');
    fill.style.width = ((w.commits_12m || 0) / hmax) * 100 + '%';
    bar.append(fill);
    row.append(el('span', 'd', fmtDate(h.stichtag)), bar, el('span', 'n', w.commits_12m != null ? fmtInt(w.commits_12m) : '–'));
    if (h.quelle !== state.stats.quelle) row.title = 'Andere Zählmethode: ' + h.quelle;
    hist.append(row);
  }
  if (series.some((s) => s.h.quelle !== state.stats.quelle)) {
    hist.append(el('p', 'hint', 'Blasse Balken: Lauf mit älterer Zählmethode, nicht direkt vergleichbar.'));
  }

  const a = $('d-repo');
  a.href = 'https://github.com/' + r.repo;
  a.textContent = 'Repo auf GitHub: ' + r.repo + ' ↗';

  $('detail').showModal();
}

// ---------- Start ----------
async function refresh(force) {
  const btn = document.getElementById('refresh');
  const note = document.getElementById('offline');
  btn.classList.add('spin');
  note.hidden = true;
  try {
    await loadStats();
  } catch (e) {
    if (!state.stats) {
      document.getElementById('meta').textContent = 'Daten konnten nicht geladen werden.';
      btn.classList.remove('spin');
      return;
    }
  }
  renderList(); // sofort mit Commits (und ggf. gespeicherten Kursen) anzeigen
  try {
    await loadPrices(force);
  } catch (e) {
    note.textContent = state.pricesAt
      ? 'Kurse konnten gerade nicht aktualisiert werden – angezeigt wird der zuletzt geladene Stand.'
      : 'Kurse konnten nicht geladen werden (offline oder CoinGecko nicht erreichbar).';
    note.hidden = false;
  }
  renderList();
  btn.classList.remove('spin');
}

document.querySelectorAll('.segmented button').forEach((b) => {
  b.addEventListener('click', () => {
    state.sort = b.dataset.sort;
    document.querySelectorAll('.segmented button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    if (state.stats) renderList();
  });
});
document.getElementById('refresh').addEventListener('click', () => refresh(true));
document.getElementById('d-close').addEventListener('click', () => document.getElementById('detail').close());
document.getElementById('detail').addEventListener('click', (e) => {
  if (e.target.id === 'detail') e.target.close(); // Tipp neben das Blatt schließt es
});
// Beim Zurückkehren in die App Kurse auffrischen (falls älter als 5 Minuten)
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.stats) refresh(false); });

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
refresh(false);
