# Phase 16 — Sales pipeline and revenue goal

> **Status (2026-12-01):** see [`docs/status.md`](../status.md) for what is built, what changed in the redesign and what waits for the backend.

**Delivers:** the leads board becomes a sales pipeline: sales calls with outcomes, follow-up reminders, conversion by source, and a monthly revenue goal.
**Size:** 4 days · **Depends on:** Phase 7 (business), Phase 14 (applications)

## 1. WHY

### 1.1 The problem

Coaches spend on Instagram ads without knowing which source turns into paying clients. Follow-ups are forgotten. They set income goals ("₹10L a month") but cannot see how far they are or what it takes to get there.

### 1.2 Who it's for

The coach growing past 25 clients (Business and Elite plans), and their assistants who handle calls.

### 1.3 Why now

Applications from the coach page (Phase 14) arrive with a source. Without a pipeline view they pile up.

### 1.4 What success looks like

On Monday the coach sees: 14 applications last week, 6 calls booked, 3 converted, Instagram reels convert at 21% and ads at 8%, and they need 4 more clients to hit this month's goal.

## 2. WHAT

### 2.1 Sales calls

- Book a call on a lead: date, time, who takes it (owner or assistant).
- After the call, record the outcome: converted · follow up · not a fit · no-show, with a note.
- Today shows "Calls today" with the lead's answers one click away.

### 2.2 Follow-ups

- Every open lead has a next follow-up date (already in data); overdue follow-ups are flagged on Today and the board.
- Quick follow-up templates (WhatsApp text copied to the clipboard until messaging integrations exist).

### 2.3 Conversion by source

- Table: source · leads · calls · converted · conversion % · revenue from converted clients.
- Period selector: this month, last month, last 90 days.
- Sources with fewer than 5 leads show the counts but "—" for % (too few to judge).

### 2.4 Revenue goal

- The coach sets a monthly revenue goal in ₹.
- Business → Overview shows: income this month vs goal, the gap, and "about N more clients at your average fee" (only when there is fee data).
- Pipeline value: open leads × average fee × the coach's own conversion rate, labelled as an estimate.

## 3. PROOF

- **AC1** — A call outcome moves the lead to the right stage *(record each outcome)*
- **AC2** — Source conversion figures reconcile with the board *(count by hand)*
- **AC3** — Small samples show "—" not a percentage *(source with 3 leads)*
- **AC4** — Goal gap updates when a payment is recorded *(record one)*
- **AC5** — Overdue follow-ups appear on Today *(set one in the past)*

## 4. WHERE

| File | Purpose |
|---|---|
| apps/web/components/BusinessWorkspace.tsx | call booking, outcomes, sources table, goal card |
| apps/web/app/coach/today/page.tsx | calls today, overdue follow-ups |
| apps/web/lib/domain.ts | `sourceConversion`, `goalProgress`, `pipelineValue`, `applyCallOutcome` |
| apps/web/lib/data.ts | sample calls, goal |

## 5. WHAT TO BUILD

- [x] Book a call with date, time and owner; record outcome and note.
- [x] Outcomes move the lead's stage and add to its history.
- [x] Overdue follow-ups flagged on Today and the board; follow-up templates.
- [x] Conversion-by-source table with period selector and small-sample rule.
- [x] Monthly goal setting, progress, gap and clients-needed.
- [x] Pipeline value labelled as an estimate.
- [ ] Backend phase: calls stored, reminders sent, assistants see only their calls.
