# Phase 19 — Automated reminders

> **Status (2026-12-01):** see [`docs/status.md`](../status.md) for what is built, what changed in the redesign and what waits for the backend.

**Delivers:** the coach sets reminders once (check-ins, renewals, payments, missed workouts, follow-ups) and Arcwell sends them on time.
**Size:** 3 days (screens) + backend · **Depends on:** Phase 4, Phase 7, Phase 16

## 1. WHY

### 1.1 The problem

Coaches spend hours every week sending the same WhatsApp nudges: "check-in due tomorrow", "your renewal is on Friday", "missed two workouts, all ok?". Forgetting one loses a renewal.

### 1.2 Who it's for

Every coach with more than a handful of clients.

### 1.3 Why now

The data that triggers reminders (check-in day, renewal date, workout logs, follow-up dates) is already modelled.

### 1.4 What success looks like

The coach turns on four rules in Settings and stops sending reminders by hand. Today shows what was sent.

## 2. WHAT

### 2.1 Rules

| Rule | Trigger | Default |
|---|---|---|
| Check-in due | the day before the client's check-in day | on |
| Check-in missed | check-in day + 1 with no check-in | on |
| Renewal coming | 7 and 2 days before renewal | on |
| Payment overdue | renewal date passed, unpaid | on |
| Missed workouts | 2 planned workouts in a row not logged | off |
| Lead follow-up | follow-up date reached (reminds the coach) | on |

- Each rule: on/off, timing, message text with placeholders (`{first_name}`, `{date}`, `{amount}`), channel (Arcwell app push; WhatsApp and email later).
- Quiet hours (default 9 pm – 8 am IST).
- Per-client pause (e.g. client travelling).

### 2.2 Visibility

- Settings → "Reminders": rules, preview of the message for a sample client.
- "Upcoming" list: what will be sent in the next 7 days, with skip.
- Activity feed on Today: "Reminder sent to Priya: check-in due tomorrow".

## 3. PROOF

- **AC1** — Upcoming list matches the rules against sample data *(check 3 clients by hand)*
- **AC2** — Quiet hours move a reminder to the morning *(set one at 10 pm)*
- **AC3** — Paused clients receive nothing *(pause one)*
- **AC4** — Placeholders fill correctly in the preview *(each rule)*

## 4. WHERE

| File | Purpose |
|---|---|
| apps/web/components/SettingsWorkspace.tsx | "Reminders" tab |
| apps/web/lib/domain.ts | `upcomingReminders(clients, rules, now)`, `fillTemplate`, `applyQuietHours` |
| apps/web/lib/data.ts | default rules |

## 5. WHAT TO BUILD

- [x] Six rules with on/off, timing, text and channel.
- [x] Quiet hours and per-client pause.
- [x] Message preview with placeholders.
- [x] Upcoming 7 days with skip.
- [ ] Backend phase: scheduled job sends push to the Arcwell app; delivery log feeds the Today activity feed; WhatsApp Business API and email as later channels.
