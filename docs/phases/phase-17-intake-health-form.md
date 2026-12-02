# Phase 17 — Intake and health form

> **Status (2026-12-01):** see [`docs/status.md`](../status.md) for what is built, what changed in the redesign and what waits for the backend.

**Delivers:** every new client fills a structured intake (health, injuries, diet, lifestyle) and the coach sees it on the profile, in the plan builder and in AI drafting.
**Size:** 4 days · **Depends on:** Phase 3 (profile), Phase 13 (AI draft)

## 1. WHY

### 1.1 The problem

Coaches collect intake on Google Forms, then lose it. Plans get built without knowing about a knee injury, thyroid medication or a Jain diet. This is a safety and a quality problem.

### 1.2 Who it's for

The coach during onboarding, and later whenever they build or change a plan.

### 1.3 Why now

The AI draft (Phase 13) refuses medical red flags, but has nothing to check against. Diet plans (Phase 8) need the diet type.

### 1.4 What success looks like

A client joins through the invite link, fills the intake in the app in five minutes, and the coach opens their profile to a one-screen summary with red flags at the top.

## 2. WHAT

### 2.1 Sections

| Section | Questions |
|---|---|
| Basics | date of birth, height, weight, sex, occupation, city |
| Health | conditions (diabetes, thyroid, PCOS, BP, heart, other), medication, pregnancy / postpartum, surgeries |
| Readiness | PAR-Q style yes/no questions (chest pain, dizziness, doctor told not to exercise…) |
| Injuries | body area, when, current pain 0–10 |
| Diet | veg · egg · non-veg · Jain · vegan; allergies; foods disliked; meals per day; fasting days |
| Lifestyle | sleep hours, steps, work shift, stress 1–5, alcohol, smoking |
| Training | experience, equipment at home or gym, days per week available, session length |
| Goal | goal, target, deadline, "why now?" |

- The coach can turn optional sections off and add up to five custom questions.
- Answers are versioned: the coach can ask for an update (e.g. every 12 weeks).

### 2.2 Red flags

- Rules in `lib/domain.ts` mark answers that need attention: any PAR-Q "yes", pregnancy, heart condition, pain ≥ 6, medication that affects training.
- Red flags show at the top of the profile and in the plan builder header.
- A red flag asks the coach to record "cleared by doctor" (date and note) before AI drafting is allowed for that client.

### 2.3 Where it shows

- Profile → Overview: intake summary card; full answers in a new "Intake" tab.
- Plan builder and diet builder: diet type, injuries and equipment in the header.
- AI draft: checks list includes "Respects intake" (no exercise loading an injured area, diet type respected).
- Onboarding (get-started): the coach previews and customises the form.

## 3. PROOF

- **AC1** — Each red-flag rule triggers on its answer *(fill each)*
- **AC2** — AI draft is blocked until a red flag is cleared *(try)*
- **AC3** — Diet type and injuries show in both builders *(open both)*
- **AC4** — An update request keeps the old answers as history *(request and compare)*

## 4. WHERE

| File | Purpose |
|---|---|
| apps/web/components/IntakeForm.tsx | coach preview and customise |
| apps/web/components/ProfileTabs.tsx | summary card and Intake tab |
| apps/web/components/PlansBoard.tsx, LibraryWorkspace.tsx | headers |
| apps/web/lib/domain.ts | `intakeRedFlags`, `validateDraft` gains an intake check |
| apps/web/lib/data.ts | `INTAKES` sample answers |

## 5. WHAT TO BUILD

- [x] Eight sections, optional ones switchable, five custom questions.
- [x] Red-flag rules with tests-ready pure functions.
- [x] "Cleared by doctor" record; AI draft gated on it.
- [x] Profile summary card, Intake tab, builder headers.
- [x] Versioned answers and update requests.
- [ ] Backend phase: the client fills it in the Arcwell app; answers stored with RLS; sensitive health data encrypted.
