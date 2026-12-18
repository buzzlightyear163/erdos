// GET /api/stats — the live numbers, read from github.com/teorth/erdosproblems.
// Cached at Vercel's edge for 10 minutes, so the database is read at most a few times an hour.
import { buildStats, latestLeanProblems, RAW, FC_RAW, SOURCE_REPO } from '../lib/stats.js';
import yaml from 'js-yaml';

const MEMO = { at: 0, body: null };
const TTL = 5 * 60 * 1000;

async function get(url, ms = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'user-agent': 'erdos-counter' } });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return await res.text();
  } finally { clearTimeout(t); }
}

async function latestCommit() {
  try {
    const t = await get(`https://api.github.com/repos/${SOURCE_REPO}/commits/main`, 4000);
    const j = JSON.parse(t);
    return { sha: j.sha, date: j.commit?.committer?.date || null };
  } catch { return null; }
}

function statuses(yamlText) {
  const out = {};
  for (const p of yaml.load(yamlText)) out[String(p.number)] = p.status?.state || '';
  return out;
}

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*'); // public, read-only data
  try {
    if (!MEMO.body || Date.now() - MEMO.at > TTL) {
      const [csvText, yamlText, commit] = await Promise.all([
        get(`${RAW}/data/statistics_history.csv`),
        get(`${RAW}/data/problems.yaml`),
        latestCommit(),
      ]);
      const top = latestLeanProblems(yamlText, 1)[0];
      let leanText = null;
      if (top) { try { leanText = await get(`${FC_RAW}/${top.number}.lean`, 5000); } catch { leanText = null; } }
      const stats = buildStats({ csvText, yamlText, leanText, sourceCommit: commit });
      stats.statusOf = statuses(yamlText);
      stats.token = {
        mint: process.env.TOKEN_MINT || null,
        treasury: process.env.TREASURY_WALLET || null,
        x: process.env.X_URL || null,
      };
      MEMO.body = JSON.stringify(stats);
      MEMO.at = Date.now();
    }
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'public, s-maxage=600, stale-while-revalidate=3600');
    res.status(200).send(MEMO.body);
  } catch (e) {
    if (MEMO.body) { // serve the last good copy rather than nothing
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.setHeader('cache-control', 'public, s-maxage=60');
      return res.status(200).send(MEMO.body);
    }
    res.status(502).json({ error: 'Could not read the Erdős database right now.', detail: String(e.message || e) });
  }
}
