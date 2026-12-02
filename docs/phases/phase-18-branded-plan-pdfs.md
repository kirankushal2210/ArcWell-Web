# Phase 18 — Branded plan PDFs

> **Status (2026-12-01):** see [`docs/status.md`](../status.md) for what is built, what changed in the redesign and what waits for the backend.

**Delivers:** training plans and diet plans export as clean, branded PDFs the coach can send, print or share, like the progress report.
**Size:** 2 days · **Depends on:** Phase 6 (plans), Phase 8 (diet builder), Phase 10 (branding)

## 1. WHY

### 1.1 The problem

Some clients (and their families) still want a printed or PDF plan, and coaches who send plans as plain Word files look generic. Prim names "dull branding" as a top complaint of nutrition professionals.

### 1.2 Who it's for

Coaches with clients who are not yet on the app, older clients, and coaches who sell premium packages.

### 1.3 Why now

The printable progress report already works; plans and diets are the obvious next documents.

### 1.4 What success looks like

From the plan builder, "Download PDF" produces a one- or two-page plan with the coach's logo and colours, readable on a phone.

## 2. WHAT

### 2.1 Training plan PDF

- Header: coach brand, client name, block and week, dates.
- One section per day: exercise, sets × reps, rest, load, notes; demo QR code linking to the exercise video in the app.
- Footer: "Log every session in your Arcwell app" and the coach's contact.

### 2.2 Diet plan PDF

- Meal slots with foods in household measures (katori, roti, glass) and regional names.
- Daily totals against targets; swaps list.
- Diet type and allergies printed at the top (from intake, Phase 17).

### 2.3 Common

- Browser "Save as PDF", as the report does (no new dependency).
- Print styles: A4, page breaks between days, no navigation chrome.
- Options: include notes · include QR codes · include macros.

## 3. PROOF

- **AC1** — Both PDFs carry the coach's logo and colours *(export)*
- **AC2** — A 6-day plan breaks cleanly across pages *(print preview)*
- **AC3** — Totals on the diet PDF match the diet builder *(compare)*

## 4. WHERE

| File | Purpose |
|---|---|
| apps/web/app/coach/plans/[clientId]/print/page.tsx | printable training plan |
| apps/web/app/coach/library/diet/[clientId]/print/page.tsx | printable diet plan |
| apps/web/components/PlansBoard.tsx, LibraryWorkspace.tsx | "Download PDF" buttons |

## 5. WHAT TO BUILD

- [ ] Printable training plan with brand, days, QR demos and footer.
- [x] Printable diet plan with household measures, totals and swaps.
- [x] Print styles and options.
- [ ] Backend phase: server-rendered PDF attached to messages and emails.
