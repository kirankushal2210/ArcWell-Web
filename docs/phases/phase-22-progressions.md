# Phase 22: Apply a progression

> Agreed 2026-12-02 after studying Tonnage. Frontend only. Depends on phase 21.
> **Status (2026-12-02):** built and checked in a browser on the production build; see [`docs/status.md`](../status.md).

**Delivers:** pick exercises and weeks, choose a rule, preview it, and apply. No AI.

## 1. Why

Filling eight weeks by hand ("+2.5 kg every week on squat and bench") is the slow part of
programming. A rule does it in seconds, and the coach still sees every number before it's applied.

## 2. What

- An **"Apply a progression"** button in the builder opens a dialog with:
  - **Exercises:** every exercise in the block, grouped by day, with tick boxes.
  - **Weeks:** from week A to week B. Week A's values are the starting point.
  - **Rule**, one or more of:
    - load: + X kg a week, or + X % a week (rounded to the nearest 0.5 kg / 2.5 kg)
    - reps: − or + N a week (works on "8" and "8-10")
    - sets: + 1 every N weeks
    - RPE: + 0.5 or + 1 a week, capped at 10
  - **Lighter week (deload):** an optional week inside the range where sets drop by 40% (at
    least 1), the load drops by 10% and RPE drops by 2. The weeks after it carry on from where
    the build-up would have been.
- A **preview table** shows each exercise by week, with the values that change highlighted.
- **Never invent numbers:** a load rule only applies where week A has a load in kg ("60 kg").
  Anything else is listed as skipped, with the reason.
- **Applying** changes the draft only, so What changed lists it and Save is still needed. Weeks
  that followed are no longer identical copies after this.

## 3. Done when

- [x] The dialog lists the exercises and weeks, and shows a preview before applying.
- [x] + 2.5 kg a week on a 60 kg squat over weeks 1–4 gives 60 / 62.5 / 65 / 67.5.
- [x] + 5 % a week rounds sensibly; reps "8-10" − 1 a week gives "7-9", and never below 1.
- [x] Sets + 1 every 2 weeks and RPE + 0.5 a week (capped at 10) work.
- [x] A deload week lowers sets, load and RPE that week only.
- [x] Exercises without a kg load are listed as skipped for the load rule.
- [x] Applying shows up in What changed and needs Save.
- [x] Unit checks for the pure functions pass; tsc, build and the browser test pass.
