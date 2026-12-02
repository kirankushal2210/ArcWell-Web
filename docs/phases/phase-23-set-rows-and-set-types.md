# Phase 23: Set-by-set rows and set types

> Agreed 2026-12-02 after studying Tonnage. Frontend only. Depends on phase 21.
> **Status (2026-12-02):** built and checked in a browser on the production build; see [`docs/status.md`](../status.md).

**Delivers:** exercises whose sets differ (a top set and back-off sets), set types, and
supersets / giant sets.

## 1. Why

"Squat: 1 × 3 at RPE 8, then 3 × 5 at 90% of that" can't be written as one sets × reps line. Nor
can a superset of two exercises done back to back. Coaches write these in a notes cell today, and
the client's app can't log them properly.

## 2. What

- **Set by set:**
  - Each exercise can switch to "Set by set". Each set becomes a row with its own reps, load, RPE
    and type.
  - Switching keeps the current numbers, so 3 × 8 becomes three rows of 8. Switching back to the
    plain line is allowed only when every row is the same; otherwise the coach is asked first.
  - Set types: Warm-up · Working (the default) · Top set · Back-off · AMRAP (as many reps as
    possible) · Drop set · Myo-reps.
  - A short summary shows on the collapsed row, such as "1 × 3 top @RPE 8 · 3 × 5 back-off".
- **Supersets:**
  - "Pair with the next exercise" groups exercises under a letter: A1, A2 (a superset) or A1–A3
    (a giant set). A bracket and label show in the column, and "Unpair" splits them again.
  - Rest on the last exercise of the group is the rest after the round. The others show "no rest,
    go to the next".
- **The rest of the product:** the diff, PDF, client profile and typed lines all understand both.
  - Typed shorthand: "Squat 1x3 @8 top, 3x5 @7 backoff" makes set rows.
- **Mobile note:** the app's `PlannedExercise` has no set rows or groups yet. This goes to the
  backend phase list.

## 3. Done when

- [x] Set by set turns 3 × 8 into three rows, which can be edited, added, removed and given types.
- [x] Back to the plain line works when the rows match and asks first when they don't.
- [x] The summary line reads correctly; AMRAP shows as "AMRAP".
- [x] Pairing makes A1/A2, a third pairing makes a giant set, unpairing works, and the rest wording is right.
- [x] The diff, PDF and profile show set rows and groups.
- [x] The typed shorthand makes set rows.
- [x] tsc, build and the browser test pass.
