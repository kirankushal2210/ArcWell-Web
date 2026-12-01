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

## Run 2 — 2026-12-01, headless Chrome, production build, after phases 14–19

Setup: production build served locally; headless Chrome 1440×1000 driven over the DevTools
protocol (no packages). "Open a screen" is the time to the largest paint on a second, warm
load. "Search" is from setting the input to the next painted frame. "Save" is the plan
builder's Save plan click until "Saved" shows. "500-row table" scrolls `/coach?scale=500`
top to bottom over two seconds. Run at normal speed and with the CPU slowed 4× (a stand-in
for a budget laptop).

| Budget | Target | Normal CPU | 4× slower CPU | Status |
|---|---|---|---|---|
| Open a screen | under 300 ms | 18–128 ms on all 11 screens | 52–604 ms; over budget: Clients 604, Today 444, Messages 312 | met; watch Clients and Today on slow machines |
| Search keystroke to results | under 100 ms | 17–33 ms | 21–65 ms | met |
| Save | under 500 ms | 4 ms | 22 ms | met (in-page; re-measure once saves hit the server) |
| 500-row table | 60 fps | 61 fps, 18 rows drawn, no long tasks | 18 fps, 3 long tasks | met at normal speed; slow CPUs lag |
| Cold start | under 2 s | server ready in 0.3–0.7 s (Run 1) | — | met (server side) |

Two fixes came from the first browser run (same day, before phases 15–19 were added):
- The phone card list was drawn for all 500 clients (hidden by CSS) and re-rendered on every
  scroll frame: 1.3 MB of HTML and 30 fps. It is now memoised, drawn 30 at a time, and not
  drawn on wide screens: 61 fps.
- Today's setup checklist appeared only after loading (read from browser storage), pushing the
  page down and delaying the largest paint (332 ms). It is now read from a cookie on the
  server: 72 ms.

Accessibility (same run, Chrome accessibility tree): 19 screens, about 1,100 interactive
controls, none without an accessible name; exactly one `h1` per page; `lang="en"`; landmarks
present. A real screen-reader pass by a person is still to do.

## Still to do

- Clients and Today on slow CPUs: consider rendering fewer tasks or rows before the first paint.
- A screen-reader pass (NVDA or VoiceOver) on the five core flows.
- Repeat every number on the hosted site after the backend phase, including Save.
