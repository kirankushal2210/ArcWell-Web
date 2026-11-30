# Performance budget: measurements

Phase 11 asks for five budgets to be measured and recorded. This file holds the numbers, how
they were taken, and which ones still need a browser run.

## Run 1 — 2026-11-30, production build on the owner's Windows laptop

Setup: `npm run build && npm run start` in `apps/web`, sample data, requests from `curl` on the
same machine (no network in between). Each route was requested three times; the best is shown.

| Budget | Target | Measured | How | Status |
|---|---|---|---|---|
| Cold start | under 2 s | server ready in 318 ms; first request 116 ms | `next start` log, then `curl` | met (server side) |
| Open a screen | under 300 ms | server render 5–27 ms on every route | `curl` time_total | server side met; browser render not yet measured |
| Search keystroke to results | under 100 ms | — | needs a browser trace | not yet measured |
| Save | under 500 ms | — | saves are in-page until the backend; measure once saves hit the server | not yet measurable |
| 500-row table | 60 fps | — | `/coach?scale=500`; only ~18 rows are in the page at a time (virtualised) | structure verified; fps needs a browser trace |

Server render per route (ms): today 15 · clients 13 · clients at 500 rows 27 · profile 8 ·
AI draft 7 · check-ins 7 · messages 6 · plans 10 · business 8 · billing 7 · library 15 ·
settings 11 · get-started 7 · sign-in 5 · not-found 4.

Bundle (first load JS): 103 kB shared; largest route `/coach/clients/[id]` at 125 kB.

## Still to do

- Browser run (Chrome DevTools Performance panel, 4× CPU slowdown) for: open each screen,
  search keystroke on `/coach` and `/coach/messages`, and scrolling `/coach?scale=500`.
- Repeat every number on the hosted site after the backend phase, including Save.
