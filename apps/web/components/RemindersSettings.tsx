"use client";

import { useEffect, useMemo, useState } from "react";
import type { Client, Lead } from "@/lib/data";
import {
  CHANNELS,
  DEFAULT_QUIET,
  DEFAULT_RULES,
  HOUR_OPTIONS,
  RULE_INFO,
  RULE_ORDER,
  SAMPLE_PAUSES,
  dayHeading,
  groupByDay,
  inQuietHours,
  previewFor,
  searchClients,
  sendTime,
  timeLabel,
  unknownPlaceholders,
  upcomingReminders,
  type Pause,
  type QuietHours,
  type ReminderRule,
  type RuleKey,
  type UpcomingItem,
} from "@/lib/reminders";
import { useUnsavedGuard } from "./hooks";
import { Avatar, Button, Card, Empty, Field, SectionTitle, Skeleton, describe, inputClass } from "./ui";
import { Icon } from "./icons";

type Draft = { rules: ReminderRule[]; quiet: QuietHours; pauses: Pause[]; skipped: string[] };

const INITIAL: Draft = { rules: DEFAULT_RULES, quiet: DEFAULT_QUIET, pauses: SAMPLE_PAUSES, skipped: [] };
const PER_DAY = 6;

/**
 * Settings → Reminders: the six rules, quiet hours, per-client pause and what will be sent in
 * the next seven days. Everything saves in the page for now; sending starts with the backend.
 */
export function RemindersSettings({ clients, leads }: { clients: Client[]; leads: Lead[] }) {
  const [draft, setDraft] = useState<Draft>(INITIAL);
  const [saved, setSaved] = useState<Draft>(INITIAL);
  const [justSaved, setJustSaved] = useState(false);
  // Times depend on the viewer's clock, so the upcoming list is worked out after mount only.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);
  const invalid = draft.rules.some((r) => unknownPlaceholders(r.message).length > 0);

  const update = (next: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...next }));
    setJustSaved(false);
  };
  const setRule = (key: RuleKey, patch: Partial<ReminderRule>) =>
    update({ rules: draft.rules.map((r) => (r.key === key ? { ...r, ...patch } : r)) });

  const upcoming = useMemo(
    () =>
      now
        ? upcomingReminders({ clients, leads, rules: draft.rules, quiet: draft.quiet, paused: new Set(draft.pauses.map((p) => p.clientId)), now })
        : null,
    [clients, leads, draft.rules, draft.quiet, draft.pauses, now],
  );

  const anyOn = draft.rules.some((r) => r.on);

  return (
    <div className="grid grid-cols-1 gap-x-6 xl:grid-cols-[minmax(0,1fr)_420px]">
      <div>
        <p className="max-w-2xl text-base text-muted">
          Set each reminder once and Arcwell sends it on time through the Arcwell app, so you stop sending nudges by hand.
        </p>

        <SectionTitle right={`${draft.rules.filter((r) => r.on).length} of ${draft.rules.length} on`}>Reminders</SectionTitle>
        <Card className="p-0">
          <ul className="divide-y divide-line">
            {RULE_ORDER.map((key) => {
              const rule = draft.rules.find((r) => r.key === key);
              return rule ? <RuleRow key={key} rule={rule} quiet={draft.quiet} clients={clients} leads={leads} onChange={(p) => setRule(key, p)} /> : null;
            })}
          </ul>
        </Card>
        {!anyOn ? (
          <p className="mt-3 text-sm text-muted" role="status">
            Every reminder is off, so Arcwell will send nothing. Your clients only hear from you directly.
          </p>
        ) : null}

        <SectionTitle>Quiet hours</SectionTitle>
        <Card>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="q-start" label="From">
              <TimeSelect id="q-start" value={draft.quiet.start} onChange={(v) => update({ quiet: { ...draft.quiet, start: v } })} />
            </Field>
            <Field id="q-end" label="Until">
              <TimeSelect id="q-end" value={draft.quiet.end} onChange={(v) => update({ quiet: { ...draft.quiet, end: v } })} />
            </Field>
          </div>
          <p className="mt-3 text-sm text-muted">
            {draft.quiet.start === draft.quiet.end
              ? "No quiet hours: reminders go at the time each one is set to."
              : `A reminder due between ${timeLabel(draft.quiet.start)} and ${timeLabel(draft.quiet.end)} waits until ${timeLabel(draft.quiet.end)}. Times are IST.`}
          </p>
        </Card>

        <SectionTitle>Paused clients</SectionTitle>
        <PausePicker clients={clients} pauses={draft.pauses} onChange={(pauses) => update({ pauses })} />

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Button
            onClick={() => {
              setSaved(draft);
              setJustSaved(true);
            }}
            disabled={!dirty || invalid}
          >
            Save reminders
          </Button>
          {dirty ? (
            <Button variant="quiet" onClick={() => { setDraft(saved); setJustSaved(false); }}>
              Undo changes
            </Button>
          ) : null}
          <p className="text-sm text-muted" aria-live="polite">
            {invalid
              ? "Fix the message marked above before saving."
              : justSaved
                ? "Saved. Arcwell starts sending these once your account is connected to the Arcwell app; until then nothing goes out."
                : dirty
                  ? "You have unsaved changes."
                  : null}
          </p>
        </div>
      </div>

      <aside>
        <SectionTitle right={upcoming ? `${upcoming.filter((i) => !draft.skipped.includes(i.id)).length} to send` : undefined}>Upcoming, next 7 days</SectionTitle>
        <Upcoming
          items={upcoming}
          now={now}
          anyOn={anyOn}
          skipped={draft.skipped}
          onSkip={(id, skip) => update({ skipped: skip ? [...draft.skipped, id] : draft.skipped.filter((s) => s !== id) })}
        />
      </aside>
    </div>
  );
}

/* ------------------------------------------------------------------ one rule */

function RuleRow({
  rule,
  quiet,
  clients,
  leads,
  onChange,
}: {
  rule: ReminderRule;
  quiet: QuietHours;
  clients: Client[];
  leads: Lead[];
  onChange: (patch: Partial<ReminderRule>) => void;
}) {
  const info = RULE_INFO[rule.key];
  const id = `r-${rule.key}`;
  const unknown = unknownPlaceholders(rule.message);
  const preview = useMemo(() => previewFor(rule, clients, leads), [rule, clients, leads]);
  const msgHint = "Use {first_name}, {date} and {amount}; Arcwell fills them in for each person.";
  const msgError = unknown.length ? `${unknown.join(", ")} is not a placeholder. Use {first_name}, {date} or {amount}.` : undefined;
  const quietNote = inQuietHours(rule.at, quiet) ? `In quiet hours, so it goes at ${timeLabel(quiet.end)}` : null;

  return (
    <li className="px-5 py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p id={`${id}-name`} className="text-base font-semibold">
            {info.name}
            {info.to === "coach" ? <span className="ml-2 rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-muted">To you</span> : null}
          </p>
          <p className="text-sm text-muted">{info.description}</p>
          {info.note && rule.on ? <p className="mt-1 text-sm text-muted">{info.note}</p> : null}
        </div>
        <Switch on={rule.on} label={`${info.name} reminder`} onChange={(on) => onChange({ on })} />
      </div>

      {rule.on ? (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select
              aria-label={`When to send: ${info.name}`}
              value={rule.timing}
              onChange={(e) => onChange({ timing: e.target.value })}
              className={`${inputClass} h-10 w-auto`}
            >
              {info.timings.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
            <span className="text-sm text-muted">at</span>
            <TimeSelect label={`Time to send: ${info.name}`} value={rule.at} onChange={(at) => onChange({ at })} />
            {quietNote ? <span className="text-sm text-warning">{quietNote}</span> : null}
          </div>

          <details className="group mt-3">
            <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-1.5 rounded-lg text-sm font-semibold text-ink hover:underline [&::-webkit-details-marker]:hidden">
              <Icon name="chevron" size={14} className="transition-transform duration-[120ms] ease-quiet group-open:rotate-90" />
              Edit message
            </summary>
            <div className="mt-2 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div>
                <Field
                  id={`${id}-msg`}
                  label="Message"
                  hint={msgHint}
                  error={msgError}
                >
                  <textarea
                    {...describe(`${id}-msg`, msgError, msgHint)}
                    rows={3}
                    value={rule.message}
                    onChange={(e) => onChange({ message: e.target.value })}
                    className={`${inputClass} py-2`}
                  />
                </Field>
                <fieldset className="mt-3">
                  <legend className="mb-1.5 text-sm font-medium">Send through</legend>
                  <div className="flex flex-wrap gap-x-4 gap-y-2">
                    {CHANNELS.map((c) => (
                      <label key={c.key} className={`inline-flex min-h-10 items-center gap-2 text-sm ${c.available ? "cursor-pointer" : "cursor-not-allowed text-faint"}`}>
                        <input
                          type="radio"
                          name={`${id}-channel`}
                          value={c.key}
                          checked={rule.channel === c.key}
                          disabled={!c.available}
                          onChange={() => onChange({ channel: c.key })}
                          className="h-4 w-4 accent-ink"
                        />
                        {c.label}
                        {c.available ? null : <span className="text-xs">(coming later)</span>}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
              <div>
                <p className="mb-1.5 text-sm font-medium">Preview</p>
                {preview ? (
                  <div className="rounded-lg border border-line bg-surface p-3">
                    <p className="text-xs text-muted">{info.to === "coach" ? `To you, about ${preview.name}` : `To ${preview.name}`}</p>
                    <p className="mt-1 whitespace-pre-wrap text-base">{preview.text}</p>
                  </div>
                ) : (
                  <p className="text-sm text-muted">No client or lead matches this rule yet, so there is nothing to preview.</p>
                )}
              </div>
            </div>
          </details>
        </>
      ) : null}
    </li>
  );
}

/** On/off switch. On is dark, not red: red is kept for the screen's one primary action. */
function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className="relative mt-0.5 inline-flex min-h-10 shrink-0 items-center [@media(pointer:coarse)]:min-h-11"
    >
      <span className={`h-6 w-10 rounded-full transition-colors duration-[120ms] ease-quiet ${on ? "bg-ink" : "bg-raised"}`} aria-hidden />
      <span
        className={`absolute left-0.5 h-5 w-5 rounded-full bg-card shadow-md transition-transform duration-[220ms] ease-quiet ${on ? "translate-x-4" : ""}`}
        aria-hidden
      />
      <span className="ml-2 w-6 text-sm text-muted" aria-hidden>
        {on ? "On" : "Off"}
      </span>
    </button>
  );
}

function TimeSelect({ id, label, value, onChange }: { id?: string; label?: string; value: number; onChange: (v: number) => void }) {
  return (
    <select id={id} aria-label={label} value={value} onChange={(e) => onChange(Number(e.target.value))} className={`${inputClass} h-10 ${id ? "" : "w-auto"}`}>
      {HOUR_OPTIONS.map((m) => (
        <option key={m} value={m}>
          {timeLabel(m)}
        </option>
      ))}
    </select>
  );
}

/* ------------------------------------------------------------------ pauses */

function PausePicker({ clients, pauses, onChange }: { clients: Client[]; pauses: Pause[]; onChange: (p: Pause[]) => void }) {
  const [query, setQuery] = useState("");
  const [reason, setReason] = useState("");
  const pausedIds = new Set(pauses.map((p) => p.clientId));
  const results = searchClients(clients.filter((c) => !pausedIds.has(c.id)), query);
  const nameOf = (id: string) => clients.find((c) => c.id === id)?.name ?? "Unknown client";

  return (
    <Card>
      <p className="text-sm text-muted">A paused client gets no reminders, for example while they travel. You can still message them yourself.</p>
      {pauses.length ? (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Paused clients">
          {pauses.map((p) => (
            <li key={p.clientId} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-1">
              <Avatar name={nameOf(p.clientId)} size={24} />
              <span className="text-sm">
                <span className="font-medium">{nameOf(p.clientId)}</span>
                {p.reason ? <span className="text-muted"> ({p.reason.toLowerCase()})</span> : null}
              </span>
              <button
                type="button"
                onClick={() => onChange(pauses.filter((x) => x.clientId !== p.clientId))}
                className="rounded-full px-2.5 py-1 text-sm font-semibold text-ink hover:bg-raised"
                aria-label={`Resume reminders for ${nameOf(p.clientId)}`}
              >
                Resume
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm">No one is paused.</p>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field id="p-search" label="Pause a client">
          <input
            id="p-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a name"
            autoComplete="off"
            className={`${inputClass} h-10`}
          />
        </Field>
        <Field id="p-reason" label="Reason" optional>
          <input id="p-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Travelling" className={`${inputClass} h-10`} />
        </Field>
      </div>
      {query.trim() ? (
        results.length ? (
          <ul className="mt-3 divide-y divide-line rounded-lg border border-line" aria-label="Matching clients">
            {results.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="flex min-w-0 items-center gap-2">
                  <Avatar name={c.name} size={28} />
                  <span className="truncate text-base">{c.name}</span>
                </span>
                <Button
                  variant="secondary"
                  aria-label={`Pause reminders for ${c.name}`}
                  onClick={() => {
                    onChange([...pauses, { clientId: c.id, reason: reason.trim() }]);
                    setQuery("");
                    setReason("");
                  }}
                >
                  Pause
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted">No client matches “{query.trim()}”.</p>
        )
      ) : null}
    </Card>
  );
}

/* ------------------------------------------------------------------ upcoming */

function Upcoming({
  items,
  now,
  anyOn,
  skipped,
  onSkip,
}: {
  items: UpcomingItem[] | null;
  now: Date | null;
  anyOn: boolean;
  skipped: string[];
  onSkip: (id: string, skip: boolean) => void;
}) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  if (!items || !now) return <Skeleton lines={5} />;
  if (!anyOn) return <Empty title="Nothing will be sent" body="Every reminder is off. Turn one on and what it would send shows here." />;
  if (!items.length) return <Empty title="No reminders in the next 7 days" body="None of your clients or leads meet a rule this week, so nothing is due to go out." />;

  return (
    <Card className="p-0">
      <p className="border-b border-line px-5 py-3 text-sm text-muted">Worked out from the settings on this page. Skip one and it is not sent; the rule stays on.</p>
      {groupByDay(items).map((g) => {
        const expanded = open.has(g.day);
        const shown = expanded ? g.items : g.items.slice(0, PER_DAY);
        return (
          <section key={g.day} aria-labelledby={`up-${g.day}`} className="border-b border-line last:border-b-0">
            <h3 id={`up-${g.day}`} className="flex items-baseline justify-between bg-surface px-5 py-2 text-sm font-semibold">
              {dayHeading(g.day, now)}
              <span className="tnum font-mono text-xs font-normal text-muted">{g.items.length}</span>
            </h3>
            <ul className="divide-y divide-line">
              {shown.map((it) => {
                const off = skipped.includes(it.id);
                const rule = RULE_INFO[it.rule];
                return (
                  <li key={it.id} className={`flex items-start gap-3 px-5 py-3 ${off ? "opacity-60" : ""}`}>
                    <span className="tnum w-16 shrink-0 pt-0.5 font-mono text-sm text-muted">{sendTime(it.when)}</span>
                    <div className="min-w-0 flex-1">
                      <p className={`text-base ${off ? "line-through" : ""}`}>
                        <span className="font-medium">{rule.to === "coach" ? "You" : it.name}</span>
                        <span className="text-muted"> · {rule.name}{rule.to === "coach" ? ` (${it.name})` : ""}</span>
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-sm text-muted">{it.text}</p>
                      {it.condition || it.moved || off ? (
                        <p className="mt-1 text-xs text-muted">
                          {[off ? "Skipped" : null, it.condition, it.moved ? "Moved out of quiet hours" : null].filter(Boolean).join(" · ")}
                        </p>
                      ) : null}
                    </div>
                    <Button
                      variant="quiet"
                      className="shrink-0 px-3"
                      onClick={() => onSkip(it.id, !off)}
                      aria-label={`${off ? "Undo skip" : "Skip"}: ${rule.name} for ${it.name}, ${dayHeading(g.day, now)} ${sendTime(it.when)}`}
                    >
                      {off ? "Undo" : "Skip"}
                    </Button>
                  </li>
                );
              })}
            </ul>
            {g.items.length > PER_DAY ? (
              <button
                type="button"
                onClick={() => setOpen((s) => { const n = new Set(s); if (expanded) n.delete(g.day); else n.add(g.day); return n; })}
                aria-expanded={expanded}
                className="w-full px-5 py-2.5 text-left text-sm font-semibold text-ink hover:bg-surface"
              >
                {expanded ? "Show fewer" : `Show ${g.items.length - PER_DAY} more on ${dayHeading(g.day, now)}`}
              </button>
            ) : null}
          </section>
        );
      })}
    </Card>
  );
}
