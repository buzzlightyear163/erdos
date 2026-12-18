// Builds data/stats.local.json from a local clone of teorth/erdosproblems (for previews only).
import fs from 'node:fs';
import { buildStats, latestLeanProblems, FC_RAW } from '../lib/stats.js';

const repo = process.argv[2];
const out = process.argv[3];
const csvText = fs.readFileSync(`${repo}/data/statistics_history.csv`, 'utf8');
const yamlText = fs.readFileSync(`${repo}/data/problems.yaml`, 'utf8');
const top = latestLeanProblems(yamlText, 1)[0];
const res = await fetch(`${FC_RAW}/${top.number}.lean`);
const leanText = res.ok ? await res.text() : null;
const stats = buildStats({ csvText, yamlText, leanText });
fs.writeFileSync(out, JSON.stringify(stats, null, 1));
console.log('solved', stats.solved, '/', stats.total, 'lean', stats.lean, 'week', stats.week, 'month', stats.month, 'era', stats.era);
console.log('latest', stats.latest?.number, stats.latest?.date, stats.latest?.status, !!stats.latest?.statement);
console.log('series', stats.series.length, stats.series[0], stats.series.at(-1));
