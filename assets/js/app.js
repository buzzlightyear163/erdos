// ERDOS front page. Everything shown comes from /api/stats, which reads teorth/erdosproblems.
const $ = (id) => document.getElementById(id) || NULLEL;
const NULLEL = new Proxy({ style: {}, firstChild: { nodeValue: '' }, setAttribute() {}, classList: { add() {}, remove() {} }, getBoundingClientRect: () => ({ width: 0, height: 0 }), replaceChildren() {} }, { set: () => true, get: (t, k) => (k in t ? t[k] : undefined) });
const has = (id) => !!document.getElementById(id);
const fmt = (n) => n.toLocaleString('en-US');
const signed = (n) => (n > 0 ? `+${fmt(n)}` : n === 0 ? '±0' : `−${fmt(-n)}`);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = (d) => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
const shortDate = (iso) => { const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCFullYear()}`; };
const SVGNS = 'http://www.w3.org/2000/svg';

// Where the data comes from. Empty = this site's own /api. The looks showroom demo sets window.ERDOS_API.
const API = (window.ERDOS_API || '').replace(/\/$/, '');
let STATS = null;
let lastLean = null;

async function load() {
  const res = await fetch(`${API}/api/stats`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`stats ${res.status}`);
  return res.json();
}

const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const utcStamp = (iso) => { const d = new Date(iso); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCFullYear()}, ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };

function renderText(s) {
  $('version').textContent = `v${s.lean}`;
  $('solved').textContent = fmt(s.solved);
  $('total').textContent = fmt(s.total);
  $('lean').firstChild.nodeValue = fmt(s.lean);
  $('leanWeek').textContent = signed(s.week.lean);
  $('leanMonth').textContent = signed(s.month.lean);
  $('leanEra').textContent = fmt(s.era.lean);
  $('since').textContent = `+${fmt(s.solved - s.era.solved)} since Sep 2025`;
  $('eraSolved').textContent = fmt(s.era.solved);
  $('eraTotal').textContent = fmt(s.era.total);
  $('nowTotal').textContent = fmt(s.total);
  $('snap').textContent = `${utcStamp(s.source.lastSnapshot)} UTC`;
  if (s.lastStep) $('lastStep').textContent = `${fmt(s.lastStep.from)} → ${fmt(s.lastStep.to)} on ${utcStamp(s.lastStep.t)} UTC`;
  if (has('ticker')) {
    const items = [s.latest, ...s.recent].filter(Boolean).map((p) =>
      `<span class="tk"><b>#${esc(p.number)}</b> ${esc(p.status)} <i>checked ${shortDate(p.date).slice(0, -5)}</i></span>`).join('<span class="tk-sep">∎</span>');
    $('ticker').innerHTML = `<div class="ticker__run">${items}<span class="tk-sep">∎</span>${items}<span class="tk-sep">∎</span></div>`;
  }
}

function renderToken(s) {
  const t = s.token || {};
  if (t.mint && has('ca')) {
    $('ca').hidden = false;
    $('caText').textContent = `${t.mint.slice(0, 6)}…${t.mint.slice(-6)}`;
    $('caBuy').href = `https://pump.fun/coin/${encodeURIComponent(t.mint)}`;
    $('caBtn').onclick = async () => {
      try { await navigator.clipboard.writeText(t.mint); $('caCopy').textContent = 'copied'; setTimeout(() => { $('caCopy').textContent = 'copy'; }, 1600); } catch { /* ignore */ }
    };
  }
  if (t.x && has('footLinks') && !document.getElementById('xLink')) {
    const a = document.createElement('a'); a.id = 'xLink'; a.href = t.x; a.rel = 'noopener'; a.textContent = 'X';
    $('footLinks').prepend(a);
  }
}

function renderLog(s) {
  if (!has('logRows')) return;
  const rows = s.steps.slice(0, 12).map((st) => {
    const gain = st.to - st.from;
    return `<tr class="${gain >= 10 ? 'bigstep' : ''}"><td class="mono">${utcStamp(st.t)}</td><td class="num">${fmt(st.from)}</td><td class="num">${fmt(st.to)}</td>` +
      `<td class="num step">+${fmt(gain)}</td><td><a href="https://github.com/${esc(s.source.repo)}/commit/${esc(st.commit)}" rel="noopener">${esc(st.commit.slice(0, 7))} ↗</a></td></tr>`;
  });
  $('logRows').innerHTML = rows.join('') || '<tr><td colspan="5" class="empty">No steps yet.</td></tr>';
}

function fmtTlDate(d) {
  if (/^\d{4}-\d{2}$/.test(d)) { const [y, m] = d.split('-'); return `${MONTHS[+m - 1].slice(0, 3)} ${y}`; }
  return shortDate(d);
}

async function renderTimeline(s) {
  if (!has('tl')) return;
  let data;
  try { data = await (await fetch('data/timeline.json', { cache: 'no-store' })).json(); } catch { return; }
  const stamp = (l) => `<span class="tag tag--${l === 'accepted' ? 'accepted' : 'claimed'}">${l === 'accepted' ? 'Accepted' : 'Claimed'}</span>`;
  $('tl').innerHTML = data.rows.map((r) => {
    const probs = (r.problems || []).map((n) => {
      const st = s?.statusOf?.[n];
      return `<a class="tl__prob" href="https://www.erdosproblems.com/${esc(n)}" rel="noopener"><b>#${esc(n)}</b>${st ? ` <span class="st">${esc(st)}</span>` : ''}</a>`;
    }).join('');
    return `<li><div class="tl__date">${fmtTlDate(r.date)}${stamp(r.label)}</div>` +
      `<div><p class="tl__title">${esc(r.title)}</p><p class="tl__text">${esc(r.text)}</p>` +
      `<p class="tl__meta">${probs}<a href="${esc(r.source.url)}" rel="noopener">Source: ${esc(r.source.name)} ↗</a></p></div>` +
      `<div class="tl__stamp">${stamp(r.label)}</div></li>`;
  }).join('');
}

async function renderBuybacks(s) {
  if (!has('bbRows')) return;
  let b;
  try { b = await (await fetch(`${API}/api/buybacks`, { cache: 'no-store' })).json(); } catch { b = { error: true, buys: [] }; }
  if (!b.configured) {
    $('bbRows').innerHTML = '<tr><td colspan="5" class="empty">No buybacks yet. Once the treasury wallet is live, every buy it makes shows up here by itself, read from Solana.</td></tr>';
    return;
  }
  const leanOn = new Map();
  for (let i = 1; i < s.series.length; i++) leanOn.set(s.series[i][0], s.series[i][2] - s.series[i - 1][2]);
  if (b.error && !b.buys.length) {
    $('bbRows').innerHTML = '<tr><td colspan="5" class="empty">Could not read the treasury wallet right now. Try again in a minute.</td></tr>';
  } else if (!b.buys.length) {
    $('bbRows').innerHTML = '<tr><td colspan="5" class="empty">No buybacks yet. The first one lands the first day the counter goes up after launch.</td></tr>';
  } else {
    $('bbRows').innerHTML = b.buys.map((x) => {
      const day = x.time ? x.time.slice(0, 10) : null;
      const moved = day && leanOn.has(day) ? leanOn.get(day) : null;
      return `<tr><td class="mono">${x.time ? utcStamp(x.time) : '—'}</td><td class="num">${x.sol.toLocaleString('en-US', { maximumFractionDigits: 3 })}</td>` +
        `<td class="num">${Math.round(x.tokens).toLocaleString('en-US')}</td><td class="num ${moved > 0 ? 'step' : ''}">${moved === null ? '—' : signed(moved)}</td>` +
        `<td><a href="https://solscan.io/tx/${esc(x.sig)}" rel="noopener">${esc(x.sig.slice(0, 8))}… ↗</a></td></tr>`;
    }).join('');
    const sol = b.buys.reduce((a, x) => a + x.sol, 0);
    const tok = b.buys.reduce((a, x) => a + x.tokens, 0);
    const days = new Set(b.buys.map((x) => x.time?.slice(0, 10)).filter(Boolean)).size;
    $('bbTotals').innerHTML = `<div><b>${sol.toLocaleString('en-US', { maximumFractionDigits: 2 })}</b><span>SOL spent on buybacks</span></div>` +
      `<div><b>${Math.round(tok).toLocaleString('en-US')}</b><span>$ERDOS bought back</span></div>` +
      `<div><b>${days}</b><span>days with a buyback</span></div>`;
  }
  $('bbWallet').innerHTML = `Treasury wallet: <a href="https://solscan.io/account/${esc(b.treasury)}" rel="noopener">${esc(b.treasury)}</a>`;
}

function renderMeter(s) {
  const pre = s.era.solved / s.total;
  const ai = (s.solved - s.era.solved) / s.total;
  $('meterPre').style.width = `${pre * 100}%`;
  $('meterAi').style.width = `${ai * 100}%`;
  $('meterMark').style.left = `${pre * 100}%`;
  $('meterMarkLabel').textContent = `Sep 2025: ${fmt(s.era.solved)}. The AI wave starts here.`;
  $('meter').setAttribute('aria-label', `${s.solved} of ${s.total} solved; ${s.era.solved} were solved in September 2025.`);
  const ticks = [0, 250, 500, 750, 1000, s.total];
  $('meterTicks').innerHTML = ticks.map((t) => `<span style="left:${(t / s.total) * 100}%">${fmt(t)}</span>`).join('');
}

function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}

function renderPlot(s) {
  const host = $('plot');
  const W = Math.max(300, Math.round(host.clientWidth));
  const mobile = W < 520;
  const aspect = +host.dataset.aspect || 0.45;
  const H = mobile ? Math.round(W * 0.78) : Math.round(Math.min(350, Math.max(220, W * aspect)));
  const m = { l: 38, r: mobile ? 40 : 46, t: 10, b: 26 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const pts = s.series.map(([d, solved, lean]) => ({ t: Date.parse(`${d}T12:00:00Z`), solved, lean }));
  const t0 = pts[0].t; const t1 = pts[pts.length - 1].t;
  const yMax = Math.ceil((Math.max(...pts.map((p) => p.solved)) + 60) / 100) * 100;
  const x = (t) => m.l + ((t - t0) / (t1 - t0)) * iw;
  const y = (v) => m.t + ih - (v / yMax) * ih;

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot', role: 'img', 'aria-label': 'Line chart of Erdős problems solved and solved in Lean over time' });
  // light grid
  const grid = el('g', { class: 'grid' }, svg);
  for (let v = 100; v < yMax; v += 100) el('line', { x1: m.l, x2: m.l + iw, y1: y(v), y2: y(v) }, grid);

  // ticks (pgfplots style: inward)
  const ticks = el('g', { class: 'tick' }, svg);
  for (let v = 0; v <= yMax; v += 100) {
    el('line', { x1: m.l, x2: m.l + 4, y1: y(v), y2: y(v) }, ticks);
    el('line', { x1: m.l + iw - 4, x2: m.l + iw, y1: y(v), y2: y(v) }, ticks);
    const tx = el('text', { x: m.l - 6, y: y(v) + 4, 'text-anchor': 'end' }, ticks); tx.textContent = v;
  }
  const start = new Date(t0);
  for (let d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)); d.getTime() <= t1; d.setUTCMonth(d.getUTCMonth() + 1)) {
    const xx = x(d.getTime());
    const major = d.getUTCMonth() % 3 === 0;
    el('line', { x1: xx, x2: xx, y1: m.t + ih, y2: m.t + ih - (major ? 5 : 2.5) }, ticks);
    if (major && (!mobile || d.getUTCMonth() % 6 === 0)) {
      const label = d.getUTCMonth() === 0 ? `Jan ’${String(d.getUTCFullYear()).slice(2)}` : `${MONTHS[d.getUTCMonth()].slice(0, 3)} ’${String(d.getUTCFullYear()).slice(2)}`;
      const tx = el('text', { x: xx, y: m.t + ih + 18, 'text-anchor': 'middle' }, ticks); tx.textContent = label;
    }
  }
  el('rect', { x: m.l, y: m.t, width: iw, height: ih, class: 'axis' }, svg);

  const line = (key) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p[key]).toFixed(1)}`).join('');
  el('path', { d: line('solved'), class: 'l-solved' }, svg);
  const leanPath = el('path', { d: line('lean'), class: 'l-lean' }, svg);

  const lp = pts[pts.length - 1];
  el('circle', { cx: x(lp.t), cy: y(lp.solved), r: 2.6, class: 'dot-solved' }, svg);
  el('circle', { cx: x(lp.t), cy: y(lp.lean), r: 3, class: 'dot-lean' }, svg);
  const e1 = el('text', { x: m.l + iw + 6, y: y(lp.solved) + 4, class: 'end' }, svg); e1.textContent = fmt(lp.solved);
  const e2 = el('text', { x: m.l + iw + 6, y: y(lp.lean) + 4, class: 'end end-lean' }, svg); e2.textContent = fmt(lp.lean);

  // legend
  const lg = el('g', { class: 'legend', transform: mobile ? `translate(${m.l + 10},${Math.round(y(Math.min(330, yMax * 0.47)))})` : `translate(${m.l + 12},${m.t + 12})` }, svg);
  const lw = mobile ? 168 : 214;
  el('rect', { x: 0, y: 0, width: lw, height: 42 }, lg);
  el('line', { x1: 8, x2: 30, y1: 14, y2: 14, class: 'l-solved' }, lg);
  el('line', { x1: 8, x2: 30, y1: 30, y2: 30, class: 'l-lean' }, lg);
  const a = el('text', { x: 38, y: 18 }, lg); a.textContent = 'solved';
  const b = el('text', { x: 38, y: 34 }, lg); b.textContent = mobile ? 'checked in Lean' : 'checked by computer (Lean)';

  // red-pen note on the biggest 3-day jump of the red line (computed, not hand-placed)
  let best = { gain: 0 };
  for (let i = 0; i < pts.length; i++) {
    let j = i; while (j + 1 < pts.length && pts[j + 1].t - pts[i].t <= 3 * 864e5) j++;
    const gain = pts[j].lean - (i ? pts[i - 1].lean : pts[i].lean);
    if (gain > best.gain) best = { gain, i, j };
  }
  if (best.gain >= 25) {
    // trim the window to the days the red line actually moved
    let { i, j } = best;
    while (j > i && pts[j].lean === pts[j - 1].lean) j--;
    while (i < j && i > 0 && pts[i].lean === pts[i - 1].lean) i++;
    const before = i ? pts[i - 1].lean : pts[i].lean;
    const px = x(pts[j].t) - 5; const py = y(before + best.gain * 0.55);
    // write the note in the empty band between the two lines, left of the jump
    const ny = y((before + pts[j].solved) / 2 - 12);
    const nx = px - (mobile ? 28 : 46);
    const d0 = new Date(pts[i].t); const d1 = new Date(pts[j].t);
    const mon = (d) => MONTHS[d.getUTCMonth()].slice(0, 3);
    const span = i === j ? `${d1.getUTCDate()} ${mon(d1)}`
      : d0.getUTCMonth() === d1.getUTCMonth() ? `${d0.getUTCDate()}–${d1.getUTCDate()} ${mon(d1)}`
      : `${d0.getUTCDate()} ${mon(d0)} – ${d1.getUTCDate()} ${mon(d1)}`;
    const n = el('text', { x: nx, y: ny, class: 'note', 'text-anchor': 'end' }, svg);
    n.textContent = mobile ? `+${best.gain} on ${span}` : `+${best.gain} in one go, ${span}`;
    el('path', { d: `M${nx + 4},${ny - 4} C${nx + 24},${ny - 2} ${px - 18},${py - 30} ${px - 3},${py - 2}`, class: 'note-line' }, svg);
    el('path', { d: `M${px - 10},${py - 7} L${px - 2},${py - 1} L${px - 1},${py - 10}`, class: 'note-line' }, svg);
  }

  host.replaceChildren(svg);
  // draw the red line in like ink, once
  const len = leanPath.getTotalLength();
  leanPath.style.strokeDasharray = `${len}`;
  leanPath.style.strokeDashoffset = `${len}`;
  leanPath.getBoundingClientRect();
  leanPath.style.transition = 'stroke-dashoffset 1.6s cubic-bezier(.5,.05,.25,1)';
  requestAnimationFrame(() => { leanPath.style.strokeDashoffset = '0'; });
}

// A pen circle that looks hand drawn: an ellipse with a wobble that overshoots its start.
function penCircle() {
  if (!has('penCircle')) return;
  const svg = $('penCircle');
  const box = svg.getBoundingClientRect();
  const w = box.width; const h = box.height;
  if (!w || !h) return;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const cx = w / 2; const cy = h / 2; const rx = w / 2 - 3; const ry = h / 2 - 3;
  const pts = [];
  const start = -2.5; const sweep = Math.PI * 2 + 0.38;
  for (let i = 0; i <= 64; i++) {
    const k = i / 64; const a = start + k * sweep;
    const wob = 1 + 0.035 * Math.sin(a * 3 + 0.7) + 0.02 * Math.sin(a * 5) - 0.05 * k;
    pts.push([cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob * (1 - 0.06 * k)]);
  }
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2; const my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += ` Q${pts[i][0].toFixed(1)},${pts[i][1].toFixed(1)} ${mx.toFixed(1)},${my.toFixed(1)}`;
  }
  svg.innerHTML = `<path d="${d}"/>`;
  const p = svg.firstChild; const len = p.getTotalLength();
  p.style.strokeDasharray = `${len}`; p.style.strokeDashoffset = `${len}`;
  svg.classList.remove('draw'); svg.getBoundingClientRect(); svg.classList.add('draw');
}

function renderTheorem(s) {
  const L = s.latest;
  if (!L) return;
  const url = `https://www.erdosproblems.com/${L.number}`;
  $('thmTitle').textContent = `(Erdős Problem #${L.number}, checked ${shortDate(L.date)})`;
  if (L.statement) {
    $('thmStmt').innerHTML = L.statement.html + (L.statement.parts > 1 ? ` <span class="muted">(part i of ${L.statement.parts})</span>` : '');
  } else {
    $('thmStmt').innerHTML = `The full statement is on <a href="${url}" rel="noopener">erdosproblems.com/${L.number}</a>.`;
  }
  const open = /^open/.test(L.status);
  const proof = open
    ? `Settled in Lean and checked by computer on ${shortDate(L.date)}. No human has signed off on it yet, so the database still lists it as “${L.status}”.`
    : `Checked by computer in Lean on ${shortDate(L.date)}. The database lists it as “${L.status}”.`;
  const cut = proof.lastIndexOf(' ');
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  // keep the last word and the QED box together so the box never sits alone on a line
  $('thmProof').innerHTML = `${esc(proof.slice(0, cut))} <span class="nowrap">${esc(proof.slice(cut + 1))}<span class="qed" aria-label="end of proof"></span></span>`;
  const proofHost = L.proofUrl ? new URL(L.proofUrl).hostname.replace(/^www\./, '').replace(/-registry\.org$/, '') : null;
  const rows = [
    ['problem', `<a href="${url}" rel="noopener">erdosproblems.com/${L.number}</a>`],
    ['status', L.status, open ? 'red' : ''],
    L.prize ? ['prize', L.prize] : null,
    proofHost ? ['proof', `<a href="${L.proofUrl}" rel="noopener">${proofHost} ↗</a>`] : null,
    ['area', (L.tags[0] || '—')],
  ].filter(Boolean);
  $('thmMeta').innerHTML = rows.map(([k, v, c]) => `<dt>${k}</dt><dd class="${c || ''}">${v}</dd>`).join('');
}

function renderAll(s) {
  renderText(s); renderMeter(s); renderPlot(s); renderTheorem(s); renderToken(s); renderLog(s);
  if (lastLean !== s.lean) { requestAnimationFrame(penCircle); lastLean = s.lean; }
}

let firstRun = true;
async function tick() {
  try {
    STATS = await load(); renderAll(STATS);
    if (firstRun) { firstRun = false; renderTimeline(STATS); }
    renderBuybacks(STATS);
  } catch (e) { console.error(e); }
}

let rz;
window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (STATS) { renderPlot(STATS); penCircle(); } }, 150); });
document.fonts?.ready.then(() => { if (STATS) penCircle(); });
tick();
setInterval(tick, 5 * 60 * 1000);
