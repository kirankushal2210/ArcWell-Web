# Build status by phase

Updated 2026-12-02. The phase specs in `docs/phases/` were written before the 2026-11-30
usability redesign, so some of their wording is out of date. For example, the rail is now
248 px with six items, not 232 px with eight. Ticked boxes in phases 10–20 mean the frontend
part is built and was checked in a browser. This file is the summary per phase.

**Key:**
- **Built:** works on sample data in the browser.
- **Changed:** built differently from the spec, on purpose.
- **Backend:** waits for the backend phase.
- **Owner:** needs the owner's input.

| Phase | Frontend | What is left |
|---|---|---|
| 0 Foundations | Built: Next.js app, routes, not-found, sign-in screens (email code, session ended, signed out) | **Backend:** real auth, env values, hosting, domain, setup page |
| 1 Shell | Built. **Changed:** 248 px rail with 6 items and Settings under the coach's name; content max width 1360 px | — |
| 2 Clients | Built: list, 5 filters, search, row menu, keyboard, 500-row scale test, stage board | **Backend:** paged loading from the server |
| 3 Profile | Built: 7 tabs, charts, photos, printable report | **Backend:** dated measurements table, RLS, migration |
| 4 Check-ins | Built: queue, review, J/K/R/Ctrl+Enter/Esc/?, bulk review, quick replies, photo viewer | — |
| 5 Messages | Built: send, photo/PDF, voice notes, search, broadcast, offline retry | **Backend:** real sending and upload progress |
| 6 Workout builder | Built, plus 2026-12-01 additions: RPE ranges, primer/main/finisher, day notes, rest days. These match the mobile app's `PlannedExercise` and `TrainingDay`. | — |
| 7 Business | Built. 2026-12-01 additions: half-yearly billing (monthly × 5.5) and refund rules on Billing, invoices and the public `/refunds` page | **Backend:** payments; **Owner:** refund processing time and final wording |
| 8 Library | Built: exercises with custom video, Indian foods, recipes, diet builder | **Backend:** licensed datasets (200+ demos, 150+ recipes, regional names) |
| 9 Teams | Built: assistants, assign, revoke, activity, permissions screens | **Backend:** server-side roles and isolation tests |
| 10 White-label | Built 2026-12-01: brand is saved; applies to the workspace, plan PDFs and the progress report on Business/Elite; previews of sign-in, email and PDF | **Backend:** own domain, branded sign-in and emails served on it |
| 11 Performance | Built: budgets measured (`docs/performance.md`); automated accessibility-tree and keyboard audit, see below | Slow-CPU budget misses (owner decided not needed); a human screen-reader pass |
| 12 Launch | — | **Backend** and **Owner**: tests, security, monitoring, 5-coach trial |
| 13 AI drafts | Built: review screen, validator checks, intake gate, monthly cap, draft record | **Backend:** drafting on the server, cost measurement |
| 14 Coach page | Built (see ticks) | **Backend:** brand on the public page, rate-limited server action |
| 15 Stories | Built | **Backend:** consent through the client app |
| 16 Sales pipeline | Built, plus a calls calendar (week view) | **Backend:** stored calls, reminders |
| 17 Intake | Built | **Backend:** filled in the app, encrypted storage |
| 18 Plan PDFs | Built: training and diet PDFs, print options; 2026-12-01 additions: rest days, RPE, fixed column widths, diet swaps | **Backend:** QR codes linking to exercise videos in the app; server-made PDFs |
| 19 Reminders | Built | **Backend:** scheduled sending |
| 20C Booking calendar | Built 2026-12-01: weekly hours and call types (Settings › Calendar); free slots when booking a call; applicants pick a free call on the coach page; calls on the lead and in the calls calendar | **Backend:** Google Calendar sync, reminders, booking from the client app |
| 20D Half-yearly + refunds | Built 2026-12-01 (see phase 7) | **Owner:** processing time, final wording |
| 20A Indian food at scale | — | **Backend** |
| 21 Multi-week blocks | Built 2026-12-02: weeks that differ, week strip, later weeks follow edits, duplicate / copy / move / delete weeks, All weeks overview, own templates, move exercises between days | **Backend:** the app needs weeks (see below); templates saved to the account |
| 22 Progressions | Built: + kg or % a week, reps, sets, RPE, lighter week, preview, skipped list | — |
| 23 Set rows and supersets | Built: set by set with 7 set types, A1/A2 supersets and giant sets, shorthand “Squat 1x3 @8 top, 3x5 @7 backoff”, in the diff, PDF and profile | **Backend:** the app needs set rows and groups |
| 24 Sheet import | Built: .xlsx (read in the browser, first sheet), CSV and pasted cells; column matching, library name matching, bad rows by number; Sheet view; Download as CSV that imports back | — |
| 25 Lift videos | Built: Check-ins › Lift videos queue, frame-accurate player, timestamped comments with drawings, compare, send and undo, live counts on the rail, Today and the tab, client profile list; error, unsupported, offline states. Sample clips are drawn shapes | **Backend:** filming and upload in the app, video storage and processing |

## What the Arcwell app needs for phases 21–25

The coach web now plans things the app can't show yet. These are backend-phase tasks:
- `TrainingProgram` gets a list of weeks, or the server sends the current week each Monday.
- `PlannedExercise` gets set rows (`reps`, `load`, `rpe`, `type`) and a superset group letter. The logger then needs a row per set.
- A “Film this set” button on the workout screen, with upload, and the coach's comments shown at their moment when the client plays the clip back.

## Accessibility check, 2026-12-01

This is an automated audit of the browser's accessibility tree, which is what screen readers
read. It covered 35 screens and states, including open dialogs, the booking picker and the
sign-out confirmation.

**Results:**
- Every control has a name.
- Every page has one h1 and a main landmark, and heading levels don't skip.
- Every id reference resolves.
- Nothing focusable is hidden from screen readers.

**Keyboard checks:**
- The skip link comes first.
- Every focused control shows a visible ring.
- Tab and Shift+Tab stay inside every pop-up.
- Escape closes a pop-up, and focus returns to the button that opened it.
- Typing inside a pop-up never moves focus.

**Fixed on the way:**
1. The search box and the More button pointed at lists before they existed.
2. The "Call booked" column heading id contained a space.
3. The GST invoice page had no h1.
4. Pop-ups didn't keep focus inside.
5. Pop-ups pulled focus to their first field on every keystroke.

**2026-12-02:** the same audit covered 14 more states for phases 21–25: Sheet view, All weeks, the progression, import, template and copy dialogs, the empty plan, the lift-video queue and a clip, compare, shortcuts, an unsupported clip, the profile Workouts tab and Today. All passed, with no console errors.

**Still open:** a pass by a person using NVDA or VoiceOver on the five core flows.
