# Phase 14 — Coach page and applications

> **Status (2026-12-01):** see [`docs/status.md`](../status.md) for what is built, what changed in the redesign and what waits for the backend.

**Delivers:** every coach gets a public page (their invite link) that sells their coaching and collects applications straight into Business → Leads.
**Size:** 4 days · **Depends on:** Phase 7 (leads), Phase 10 (branding)

## 1. WHY

### 1.1 The problem

Indian coaches find clients through Instagram ads and reels, then lose track of them in DMs. Agencies such as IOC System charge established coaches to build "funnels": a page, a video, an application form and a sales call. Arcwell already has a leads board, but nothing feeds it.

### 1.2 Who it's for

The coach who runs ads or posts reels and wants every interested person captured, qualified and followed up.

### 1.3 Why now

The invite link already exists in the product story. Turning it into a page costs little and makes Arcwell the first stop of the client journey, not the third.

### 1.4 What success looks like

A prospect taps the link in the coach's Instagram bio, reads the page, applies in under two minutes, and appears in Leads as "New", with their answers and where they came from.

## 2. WHAT

### 2.1 The public page (`/c/[coach-handle]`)

| Section | Content |
|---|---|
| Hero | coach name, photo, one-line promise, primary "Apply" button |
| About | short bio, qualifications, coaching focus |
| Results | transformation stories the coach chose to show (Phase 15), only with client consent |
| How it works | the journey: onboarding → transformation → maintenance |
| Packages | optional: package names and prices the coach chose to show |
| FAQ | coach-written questions and answers |
| Apply | the application form |

- Carries the coach's branding (Phase 10): name, logo, colours.
- Works on a phone first: most visitors come from Instagram.
- The source of each visit is read from the link (`?src=instagram`, `?src=reel`, `?src=referral`) and stored with the application.

### 2.2 The application form

- Fixed questions: name, phone (WhatsApp), email, age, city, goal.
- Coach-chosen questions from a small set: current weight, training experience, diet type, budget band, preferred start date, "why now?".
- The coach can mark questions as required.
- Consent line: the applicant agrees to be contacted.

### 2.3 In the coach workspace

- Settings → "Coach page": edit every section, reorder sections, show/hide, preview at phone and laptop width, copy the link per source.
- Each application becomes a lead in stage "New" with the answers in its history and the source as its `source`.
- Today shows "New applications" with a count.

### 2.4 States

| State | Requirement |
|---|---|
| Page unpublished | the editor says so; the public link shows a polite "not taking clients" page |
| Form error | field-level messages, nothing lost |
| Offline (applicant) | the form keeps its answers and says it will send when back online |
| Submitted | thank-you screen that says what happens next ("Priya will WhatsApp you within a day") |

## 3. PROOF

- **AC1** — The public page renders at 360 px and 1280 px with the coach's brand *(view both)*
- **AC2** — An application appears in Leads as "New" with answers and source *(submit one per source)*
- **AC3** — Required questions block submission with a clear message *(submit empty)*
- **AC4** — Hidden sections do not render on the public page *(hide two, check)*
- **AC5** — Keyboard and screen reader can complete the form *(walk)*

## 4. WHERE

| File | Purpose |
|---|---|
| apps/web/app/c/[handle]/page.tsx | the public page (outside the coach shell) |
| apps/web/components/CoachPage.tsx | page sections, shared by the public page and the preview |
| apps/web/components/ApplicationForm.tsx | the form |
| apps/web/components/SettingsWorkspace.tsx | new "Coach page" tab |
| apps/web/lib/data.ts | `COACH_PAGE` sample content |
| apps/web/lib/domain.ts | `applicationToLead`, `validateApplication`, `sourceFromQuery` |

## 5. WHAT TO BUILD

### 5.1 Public page
- [x] Seven sections render from coach content, in the coach's order.
- [ ] Brand colours and logo applied; platform brand when unset.
- [x] Phone-first layout; no horizontal scroll at 360 px.
- [x] Source read from the link and kept with the application.

### 5.2 Form
- [x] Fixed and coach-chosen questions, required flags honoured.
- [x] Field-level validation in `lib/domain.ts`.
- [x] Thank-you screen with the next step.
- [x] Offline keeps answers.

### 5.3 Workspace
- [x] "Coach page" settings tab with editor and live preview at two widths.
- [x] Copy link per source.
- [x] Submissions land in Leads as "New" (in the page only until the backend phase).
- [x] Today shows new applications.

### 5.4 Backend phase (not now)
- [ ] Public route served without sign-in; applications written by a rate-limited server action with spam protection.
