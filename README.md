# ERDOS — AI just solved another one.

A live count of how many Erdős problems are solved, and how many have a proof checked by computer in Lean.
Everything is read from the open database at [teorth/erdosproblems](https://github.com/teorth/erdosproblems).

- `api/stats.js` reads `data/statistics_history.csv` and `data/problems.yaml` (cached 10 minutes).
- `api/buybacks.js` lists every buy of $ERDOS made by the treasury wallet, read from Solana.
- `data/timeline.json` is the hand-written news timeline. Every row needs a source.

Settings (Vercel environment variables): `TOKEN_MINT`, `TREASURY_WALLET`, optional `SOLANA_RPC_URL`, `LAUNCH_DATE`, `X_URL`.

Fonts: Computer Modern Unicode (SIL OFL). Maths: KaTeX (MIT).
