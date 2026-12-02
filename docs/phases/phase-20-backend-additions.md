# Phase 20 — Backend-phase additions

> **Status (2026-12-01):** see [`docs/status.md`](../status.md) for what is built, what changed in the redesign and what waits for the backend.

**Delivers:** three additions found while studying competitors (IOC System, Prim) that need the backend: Indian food data at scale, a booking calendar, and half-yearly billing with a refund policy. (Regional languages were dropped by the owner on 2026-12-01: the client app stays English only.)
**Size:** about 9 days in total · **Depends on:** the backend phase (Phases 0 and 12 backend parts)

These are planned now and built after the backend phase starts. Each section is its own small phase.

**Owner decisions (2026-12-01):** client app name "Arcwell"; no regional languages; half-yearly = monthly × 5.5; refunds: monthly none, half-yearly 7 days, yearly 15 days, GST deducted; coach page address `/c/{handle}`.

## 20A. Indian food data at scale

**Why:** diet planning on Indian food is Prim's whole product; our library has a small sample set. Coaches need thousands of foods with household measures and regional names, and 150+ recipes (Phase 8 target).

- [ ] Choose a licensed source and record its licence and citation (first candidate to check: IFCT 2017, ICMR-NIN; also branded packaged foods).
- [ ] Import pipeline into the shared database with nutrient columns, household measures (katori, roti, glass, piece), regional names and cooking method.
- [ ] Recipe nutrition computed from ingredients, so editing an ingredient updates macros at once.
- [ ] Search by any regional name in under 100 ms.
- [ ] Coach-added foods stay private to the coach.

**Proof:** licence recorded; 200+ exercises and 150+ recipes with macros; searching "dahi", "curd" and "thayir" finds the same food.

## 20B. Regional languages — dropped

The owner decided on 2026-12-01 that there will be no regional languages. The client app and web stay in English.

## 20C. Booking calendar

**Why:** coaches book consult and sales calls (Phase 16) over WhatsApp; Prim offers "Sync & Schedule".

- [x] Coach sets weekly availability and call types (sales call 20 min, check-in call 30 min).
- [ ] Booking link on the coach page (Phase 14) and in the app.
- [ ] Google Calendar sync; reminders before the call; reschedule and cancel.
- [x] Booked sales calls appear on the lead.

**Proof:** a prospect books from the coach page; the call shows in the coach's Google Calendar and on the lead.

## 20D. Half-yearly billing and refund policy

**Why:** Indian coaching and SaaS buyers expect half-yearly plans; Prim sells half-yearly and yearly with a clear refund window.

- [x] Half-yearly price = monthly × 5.5 (owner confirmed 2026-12-01), alongside monthly and yearly (× 10). Coach plan: ₹5,495 per six months.
- [ ] Public refund policy page: monthly non-refundable, half-yearly within 7 days, yearly within 15 days, 18% GST deducted from refunds, processing time stated; the owner reviews the final wording before publishing.
- [x] Billing screen shows the refund window for the coach's current plan.

**Proof:** prorated upgrade from half-yearly works; the refund page is linked from billing and invoices.
