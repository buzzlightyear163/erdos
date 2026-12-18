// Turns the raw files from github.com/teorth/erdosproblems into the numbers the site shows.
// Nothing here is invented: every figure comes from data/statistics_history.csv or data/problems.yaml.
import yaml from 'js-yaml';
import katex from 'katex';

export const SOURCE_REPO = 'teorth/erdosproblems';
export const RAW = `https://raw.githubusercontent.com/${SOURCE_REPO}/main`;
export const FC_RAW = 'https://raw.githubusercontent.com/google-deepmind/formal-conjectures/main/FormalConjectures/ErdosProblems';

// The date the open database began counting (first full snapshot), used for the red mark.
export const ERA_START = '2025-09-30T23:59:59Z';

const DAY = 86400000;

export function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const head = lines.shift().split(',');
  return lines.map((line) => {
    const cells = line.split(',');
    const row = {};
    head.forEach((h, i) => { row[h] = cells[i]; });
    return {
      commit: row.commit,
      t: Date.parse(row.date.replace(' ', 'T').replace(/ ([+-]\d\d)(\d\d)$/, '$1:$2')),
      total: +row.total_problems,
      solved: +row.total_solved,
      lean: +row.lean_solved,
    };
  }).filter((r) => Number.isFinite(r.t)).sort((a, b) => a.t - b.t);
}

function valueAt(rows, t) {
  let v = rows[0];
  for (const r of rows) { if (r.t <= t) v = r; else break; }
  return v;
}

// One point per day (the last snapshot of each UTC day), from the start of the era.
function dailySeries(rows, fromT) {
  const byDay = new Map();
  for (const r of rows) {
    if (r.t < fromT) continue;
    byDay.set(new Date(r.t).toISOString().slice(0, 10), r);
  }
  return [...byDay.entries()].map(([d, r]) => [d, r.solved, r.lean, r.total]);
}

// Every time the computer-checked count went up, with the commit that did it.
function leanSteps(rows) {
  const steps = [];
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].lean > rows[i - 1].lean) {
      steps.push({ t: new Date(rows[i].t).toISOString(), from: rows[i - 1].lean, to: rows[i].lean, commit: rows[i].commit });
    }
  }
  return steps;
}

export function latestLeanProblems(yamlText, n = 8) {
  const all = yaml.load(yamlText);
  const lean = all.filter((p) => p?.formal_status?.state === 'Lean' && p.formal_status.last_update);
  lean.sort((a, b) => String(b.formal_status.last_update).localeCompare(String(a.formal_status.last_update)) || (+b.number - +a.number));
  return lean.slice(0, n).map((p) => ({
    number: String(p.number),
    date: String(p.formal_status.last_update),
    status: p.status?.state || '',
    informal: p.informal_status?.state || '',
    prize: p.prize && p.prize !== 'no' ? p.prize : null,
    proofUrl: p.formal_status.url || null,
    tags: p.tags || [],
  }));
}

// Pull the plain-language statement out of the Lean file's docstring for the main theorem.
export function statementFromLean(lean, number) {
  if (!lean) return null;
  const re = /\/--((?:(?!-\/)[\s\S])*?)-\/\s*(?:@\[[^\]]*\]\s*)*theorem\s+(erdos_\d+[\w.]*)/g;
  let m;
  const found = [];
  while ((m = re.exec(lean))) {
    const name = m[2];
    if (!name.startsWith(`erdos_${number}`)) continue;
    if (/variants|lemma/.test(name)) continue;
    found.push({ name, doc: m[1] });
  }
  if (!found.length) return null;
  const clean = (s) => s.replace(/\s*\n\s*/g, ' ').replace(/`([^`]*)`/g, '$1')
    .replace(/\[[A-Za-z]+\d+[a-z]?\]/g, '').replace(/\s{2,}/g, ' ').replace(/\s+([.,;:])/g, '$1').trim();
  const paras = found[0].doc.trim().split(/\n\s*\n/).map(clean).filter(Boolean);
  let doc = paras[0] || '';
  // A short first paragraph is usually a title or a lead-in ("... the following holds."): add the next one.
  if ((doc.length < 80 || /[:]$|holds\.$/.test(doc)) && paras[1]) doc = `${doc} ${paras[1]}`;
  if (doc.length > 420 || doc.length < 20) return null;   // too long or too thin for the box; we link instead
  return { text: doc, parts: found.length > 1 ? found.length : 1 };
}

// Render $...$ and $$...$$ with KaTeX, escape everything else.
export function renderMath(text) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const out = [];
  const re = /\$\$([\s\S]+?)\$\$|\$([^$]+?)\$/g;
  let last = 0; let m;
  while ((m = re.exec(text))) {
    out.push(esc(text.slice(last, m.index)));
    const tex = m[1] ?? m[2];
    try {
      out.push(katex.renderToString(tex, { displayMode: !!m[1], throwOnError: true, output: 'html' }));
    } catch {
      out.push(`<code>${esc(tex)}</code>`);
    }
    last = re.lastIndex;
  }
  out.push(esc(text.slice(last)));
  return out.join('').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
}

export function buildStats({ csvText, yamlText, leanText, now = Date.now(), sourceCommit = null }) {
  const rows = parseCsv(csvText);
  const cur = rows[rows.length - 1];
  const eraT = Date.parse(ERA_START);
  const era = valueAt(rows, eraT);
  const weekAgo = valueAt(rows, now - 7 * DAY);
  const monthAgo = valueAt(rows, now - 30 * DAY);
  const steps = leanSteps(rows);
  const latest = latestLeanProblems(yamlText);
  const top = latest[0] || null;
  let statement = null;
  if (top && leanText) {
    const st = statementFromLean(leanText, top.number);
    if (st) statement = { html: renderMath(st.text), parts: st.parts };
  }
  return {
    generatedAt: new Date(now).toISOString(),
    source: {
      repo: SOURCE_REPO,
      csv: `https://github.com/${SOURCE_REPO}/blob/main/data/statistics_history.csv`,
      yaml: `https://github.com/${SOURCE_REPO}/blob/main/data/problems.yaml`,
      lastSnapshot: new Date(cur.t).toISOString(),
      lastCommit: cur.commit,
      sourceCommit,
    },
    solved: cur.solved,
    total: cur.total,
    lean: cur.lean,
    era: { date: ERA_START.slice(0, 10), solved: era.solved, lean: era.lean, total: era.total },
    week: { lean: cur.lean - weekAgo.lean, solved: cur.solved - weekAgo.solved },
    month: { lean: cur.lean - monthAgo.lean, solved: cur.solved - monthAgo.solved },
    lastStep: steps[steps.length - 1] || null,
    steps: steps.slice(-30).reverse(),
    latest: top ? { ...top, statement } : null,
    recent: latest.slice(1, 8),
    series: dailySeries(rows, eraT - 1 * DAY),
  };
}
