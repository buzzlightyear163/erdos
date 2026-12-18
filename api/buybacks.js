// GET /api/buybacks — every buy of $ERDOS made by the treasury wallet, read straight from Solana.
// A buyback is a transaction where the treasury's $ERDOS balance goes up and its SOL goes down.
// Settings (Vercel environment variables): TREASURY_WALLET, TOKEN_MINT, optional SOLANA_RPC_URL (e.g. a Helius URL) and LAUNCH_DATE.
// Without SOLANA_RPC_URL it uses the free PublicNode RPC (Solana's own public RPC refuses these requests).
const RPC = process.env.SOLANA_RPC_URL || 'https://solana-rpc.publicnode.com';
const TREASURY = process.env.TREASURY_WALLET || '';
const MINT = process.env.TOKEN_MINT || '';
const MEMO = { at: 0, body: null };
const TTL = 90 * 1000;

async function rpc(method, params) {
  const res = await fetch(RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`rpc ${method} ${res.status}`);
  const j = await res.json();
  if (j.error) throw new Error(`rpc ${method}: ${j.error.message}`);
  return j.result;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function tokenAmount(list, owner, mint) {
  let total = 0;
  for (const b of list || []) {
    if (b.owner === owner && b.mint === mint) total += Number(b.uiTokenAmount?.uiAmountString || b.uiTokenAmount?.uiAmount || 0);
  }
  return total;
}

function readBuy(tx, sig) {
  if (!tx || tx.meta?.err) return null;
  const keys = tx.transaction.message.accountKeys.map((k) => (typeof k === 'string' ? k : k.pubkey));
  const i = keys.indexOf(TREASURY);
  if (i < 0) return null;
  const tokens = tokenAmount(tx.meta.postTokenBalances, TREASURY, MINT) - tokenAmount(tx.meta.preTokenBalances, TREASURY, MINT);
  const sol = (tx.meta.postBalances[i] - tx.meta.preBalances[i]) / 1e9;
  if (!(tokens > 0 && sol < 0)) return null;
  return { sig, time: tx.blockTime ? new Date(tx.blockTime * 1000).toISOString() : null, sol: -sol, tokens };
}

async function scan() {
  const sigs = await rpc('getSignaturesForAddress', [TREASURY, { limit: 200 }]);
  const ok = sigs.filter((s) => !s.err);
  const buys = [];
  for (let i = 0; i < ok.length; i += 8) { // small batches keep the free public RPC happy
    const chunk = ok.slice(i, i + 8);
    const txs = await Promise.all(chunk.map((s) => rpc('getTransaction', [s.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]).catch(() => null)));
    txs.forEach((tx, k) => { const b = readBuy(tx, chunk[k].signature); if (b) buys.push(b); });
    if (!process.env.SOLANA_RPC_URL) await sleep(200);
  }
  buys.sort((a, b) => String(b.time).localeCompare(String(a.time)));
  return buys;
}

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*'); // public, read-only data
  res.setHeader('content-type', 'application/json; charset=utf-8');
  if (!TREASURY || !MINT) {
    res.setHeader('cache-control', 'public, s-maxage=300');
    return res.status(200).send(JSON.stringify({ configured: false, buys: [] }));
  }
  try {
    if (!MEMO.body || Date.now() - MEMO.at > TTL) {
      const buys = await scan();
      MEMO.body = JSON.stringify({
        configured: true,
        treasury: TREASURY,
        mint: MINT,
        launch: process.env.LAUNCH_DATE || null,
        scannedAt: new Date().toISOString(),
        buys,
      });
      MEMO.at = Date.now();
    }
    res.setHeader('cache-control', 'public, s-maxage=120, stale-while-revalidate=600');
    res.status(200).send(MEMO.body);
  } catch (e) {
    if (MEMO.body) { res.setHeader('cache-control', 'public, s-maxage=30'); return res.status(200).send(MEMO.body); }
    res.status(502).send(JSON.stringify({ configured: true, error: 'Could not read the treasury wallet right now.', buys: [] }));
  }
}
