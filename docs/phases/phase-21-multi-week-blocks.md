# Phase 21: Multi-week blocks

> Agreed 2026-12-02 after studying Tonnage (traintonnage.com). Frontend only, on sample data.
> **Status (2026-12-02):** built and checked in a browser on the production build; see [`docs/status.md`](../status.md).

**Delivers:** a phase (block) where each week can differ, instead of one week repeated.

## 1. Why

Coaches who program properly change the work week to week: more load, fewer reps, a lighter
week before a test. Today the builder holds one week and repeats it, so these coaches keep their
real program in a spreadsheet. Tonnage's builder is Program → Blocks → Weeks → Days, and that is
the reason coaches like it.

## 2. What

- **Shape:** a block of 1 to 16 weeks, each week with its own days. The block replaces
  `Plan.days` in the builder. The other screens (profile, report, PDFs, AI draft) show the
  client's current week.
- **Week strip** above the day columns: Week 1 … Week N, the client's current week marked "Now",
  and a "same as week N-1" marker on weeks that are copies.
- **Later weeks follow:** editing a week also changes every later week that was identical to it,
  so a fresh block still edits like one repeated week. A week that differs keeps its own changes.
  A checkbox turns this off.
- **Week actions:**
  - duplicate the week (inserted after it)
  - copy it to chosen weeks
  - add a week (built as a copy of the last week, which is what coaches start from)
  - delete the week
  - move it earlier or later
- **Week overview:** one table of the block, with weeks as rows and days as columns. Each cell
  shows the sets and exercises, marks a cell that changed from the week before, and opens that
  week when clicked.
- **Templates:** save the open week, or the whole block, as your own template. Templates are kept
  in this browser until the backend exists, and can be started from or deleted.
- **Drag across days:** drag an exercise to another day, or press Alt+← / Alt+→ to move it.
- **Change history and conflicts:** both cover every week ("Wk 3 · Day 1 — Lower").
- **Print:** prints the week open in the builder, titled "Week N of M".
- **Also built:** the actions are split into "Week N" and "Whole phase" groups, and the view switch is Columns / Sheet / All weeks.

### Mobile app note

The Arcwell app has one `TrainingProgram.days` list. The backend phase needs a `weeks` list there,
or it must send the client the current week each Monday. This is recorded in `docs/status.md`.

## 3. Done when

- [x] Sample plans load as blocks; some clients have weeks that differ (load going up, a lighter week).
- [x] The week strip switches weeks and marks "Now" and copies.
- [x] Editing week 1 of a fresh block changes every week; editing week 3 after week 5 diverged leaves week 5 alone.
- [x] Duplicate, copy to weeks, add, delete and move all work, and keep the current week inside the block.
- [x] The overview shows every week and marks changed cells; clicking a cell opens that week.
- [x] Saving a week or block as a template works, survives reload, appears in the start options, and can be deleted.
- [x] An exercise can be dragged, or moved with Alt+←/→, to another day.
- [x] The diff and conflict check name the week.
- [x] The print page, client profile and report show the current week.
- [x] tsc is clean, the build succeeds and the browser test passes.
