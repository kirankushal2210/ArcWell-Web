# Phase 15 — Transformation stories

> **Status (2026-12-01):** see [`docs/status.md`](../status.md) for what is built, what changed in the redesign and what waits for the backend.

**Delivers:** one click turns a client's logged progress into a shareable story card for Instagram and the coach page, with the client's consent.
**Size:** 4 days · **Depends on:** Phase 3 (progress), Phase 10 (branding), Phase 14 (coach page)

## 1. WHY

### 1.1 The problem

Coaches sell on results. Today they screenshot WhatsApp chats and stitch before/after photos in Canva. The numbers are unverifiable, so prospects are sceptical.

### 1.2 Who it's for

Every coach who posts results to win clients.

### 1.3 Why now

Arcwell is the only place where the result is proven: weights, adherence and photos are logged by the client in the app, every day. Showing that proof is our edge over funnel agencies and generic coaching apps.

### 1.4 What success looks like

The coach opens a client who finished a transformation, picks two photos, and has a branded card in their downloads in under a minute, with a "Verified with Arcwell logs" mark.

## 2. WHAT

### 2.1 The story builder (from the client profile)

- Pick a template: Before/after · Numbers · Journey timeline · Quote.
- Pick photos from the client's dated photo sets (front/side/back), before and after.
- Figures come only from logs: weight change, weeks, adherence %, measurements change. A figure with no data is left out, never estimated.
- Optional client quote (typed by the coach, from a check-in or message).
- Privacy controls: show first name only, initials, or anonymous; blur face on photos.
- Formats: 1080×1350 (feed), 1080×1920 (story), and a card for the coach page.

### 2.2 Consent

- A story cannot be exported or published until the client has consented.
- Consent is requested in the client's Arcwell app; the web shows the state: not asked · asked · granted · declined.
- Consent covers the chosen photos and privacy level; changing them asks again.
- Revoking consent removes the story from the coach page at once.

### 2.3 Library

- Business → "Stories": all stories, their consent state, where they are shown.
- Toggle "Show on coach page".

### 2.4 States

| State | Requirement |
|---|---|
| Not enough data | explain which figure is missing and why it is left out |
| Waiting for consent | export disabled, with "Asked on 12 Nov" |
| Declined | story kept as a private draft, cannot be exported |

## 3. PROOF

- **AC1** — Every figure on a card matches the client's logs *(compare with profile)*
- **AC2** — Export is impossible without consent *(try)*
- **AC3** — Initials-only and face blur apply to the export *(export each)*
- **AC4** — Revoking consent removes the story from the coach page *(revoke)*
- **AC5** — Card renders in the coach's brand at both sizes *(export both)*

## 4. WHERE

| File | Purpose |
|---|---|
| apps/web/components/StoryBuilder.tsx | templates, picker, preview, export (canvas → PNG, no new dependency) |
| apps/web/components/ProfileTabs.tsx | "Make a story" action in the action rail |
| apps/web/components/BusinessWorkspace.tsx | "Stories" tab |
| apps/web/lib/domain.ts | `storyFigures(client)`, `canExportStory(consent)` |
| apps/web/lib/data.ts | sample stories and consent states |

## 5. WHAT TO BUILD

- [x] Four templates with live preview.
- [x] Figures computed from logs only; missing data left out with a reason.
- [x] Photo picker from dated photo sets; face blur; name privacy levels.
- [x] Feed and story export to PNG in the coach's brand.
- [x] Consent states shown; export gated on consent.
- [x] Stories tab with "Show on coach page".
- [ ] Backend phase: consent request and answer through the client app; revocation removes it everywhere.
