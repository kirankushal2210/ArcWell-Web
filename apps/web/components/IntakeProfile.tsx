"use client";

import { useEffect, useId, useState } from "react";
import type { DoctorClearance, IntakeRecord } from "@/lib/data";
import { longDate } from "@/lib/domain";
import {
  CLEARANCE_KEY,
  dayMonth,
  intakeChanges,
  intakeGroups,
  intakeRedFlags,
  intakeSummary,
  isClearedForAI,
  latestVersion,
  parseClearance,
  requestUpdate,
  validateClearance,
  versionLabel,
  type RedFlag,
} from "@/lib/intake";
import { Button, Card, Field, describe, inputClass } from "./ui";
import { Icon } from "./icons";

/** A warning triangle, so a red flag is never shown by colour alone. */
export function FlagIcon({ size = 15, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M12 4 2.5 20h19L12 4Zm0 6v4m0 3h.01" />
    </svg>
  );
}

/**
 * The doctor's clearance for a client. Starts from the stored record and, until the backend
 * keeps it, also remembers one recorded in this browser session, so the AI draft page sees it.
 */
export function useClearance(clientId: string, initial: DoctorClearance | null): [DoctorClearance | null, (c: DoctorClearance) => void] {
  const [clearance, setClearance] = useState<DoctorClearance | null>(initial);
  useEffect(() => {
    try {
      const saved = parseClearance(window.sessionStorage.getItem(CLEARANCE_KEY(clientId)));
      if (saved) setClearance(saved);
    } catch {
      // Storage can be blocked; the stored record still shows.
    }
  }, [clientId]);
  const save = (c: DoctorClearance) => {
    setClearance(c);
    try {
      window.sessionStorage.setItem(CLEARANCE_KEY(clientId), JSON.stringify(c));
    } catch {
      // Kept on this page only.
    }
  };
  return [clearance, save];
}

/** Red flags, most serious first, each with an icon, a word and what the client said. */
export function RedFlagList({ flags }: { flags: RedFlag[] }) {
  return (
    <ul className="space-y-2">
      {flags.map((f) => (
        <li key={f.key} className="flex gap-2.5 rounded-lg bg-tintBrand px-3 py-2 text-brandInk">
          <FlagIcon className="mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-base font-semibold">
              <span className="sr-only">Red flag: </span>
              {f.label}
            </p>
            <p className="text-sm text-ink">{f.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function ClearanceStatus({ flags, cleared, clearance }: { flags: RedFlag[]; cleared: boolean; clearance: DoctorClearance | null }) {
  if (!flags.length) return null;
  return cleared && clearance ? (
    <p className="flex items-start gap-2 text-sm text-success">
      <Icon name="check" size={14} className="mt-0.5 shrink-0" />
      <span>
        Cleared by doctor on {longDate(clearance.date)}: <span className="text-ink">{clearance.note}</span>
      </span>
    </p>
  ) : (
    <p className="text-sm font-medium text-brandInk">Not cleared yet. AI drafting waits until you record a doctor&apos;s clearance.</p>
  );
}

/** Overview card: red flags first, then the one-line summary. */
export function IntakeSummaryCard({ record, clearance, onOpen }: { record: IntakeRecord | null; clearance: DoctorClearance | null; onOpen: () => void }) {
  const v = latestVersion(record);
  if (!v) {
    return (
      <Card className="mb-5">
        <p className="text-md font-semibold">Intake</p>
        <p className="mt-1 text-base text-muted">No intake yet — asked in the Arcwell app when the client joins.</p>
      </Card>
    );
  }
  const flags = intakeRedFlags(v.answers);
  const cleared = isClearedForAI(flags, clearance, v.submittedOn);
  const summary = intakeSummary(v.answers);
  return (
    <Card className="mb-5 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-md font-semibold">
          Intake
          {flags.length ? (
            <span className="ml-2 text-sm font-medium text-brandInk">
              {flags.length} {flags.length === 1 ? "red flag" : "red flags"}
            </span>
          ) : (
            <span className="ml-2 text-sm font-normal text-muted">No red flags</span>
          )}
        </p>
        <Button variant="quiet" onClick={onOpen} className="px-2">
          See all answers
        </Button>
      </div>
      {flags.length ? <RedFlagList flags={flags} /> : null}
      <ClearanceStatus flags={flags} cleared={cleared} clearance={clearance} />
      <p className="text-base">{summary.line || "—"}</p>
      <p className="text-sm text-muted">{versionLabel(record?.versions ?? [], (record?.versions.length ?? 1) - 1)} in the Arcwell app</p>
    </Card>
  );
}

/** The Intake tab: every answer by section, earlier versions, update requests and clearance. */
export function IntakeTab({
  record: initial,
  clearance,
  onClear,
  firstName,
  today,
}: {
  record: IntakeRecord | null;
  clearance: DoctorClearance | null;
  onClear: (c: DoctorClearance) => void;
  firstName: string;
  today: string;
}) {
  const id = useId();
  const [record, setRecord] = useState(initial);
  const versions = record?.versions ?? [];
  const [index, setIndex] = useState(Math.max(0, versions.length - 1));
  const [justAsked, setJustAsked] = useState(false);
  const [form, setForm] = useState({ date: today, note: "" });
  const [tried, setTried] = useState(false);
  const [editing, setEditing] = useState(false);

  if (!record || versions.length === 0) {
    return (
      <Card>
        <p className="text-md font-semibold">No intake yet</p>
        <p className="mt-1 text-base text-muted">
          {firstName} fills the intake in the Arcwell app when they join. Their health, injuries, diet and training answers will show here.
        </p>
      </Card>
    );
  }

  const latest = versions[versions.length - 1]!;
  const shown = versions[index] ?? latest;
  const previous = index > 0 ? versions[index - 1] : undefined;
  const changes = previous ? intakeChanges(previous.answers, shown.answers) : [];
  const flags = intakeRedFlags(latest.answers);
  const cleared = isClearedForAI(flags, clearance, latest.submittedOn);
  const errors = tried ? validateClearance(form, today) : {};

  const saveClearance = () => {
    setTried(true);
    const e = validateClearance(form, today);
    if (e.date || e.note) return;
    onClear({ date: form.date, note: form.note.trim() });
    setEditing(false);
    setTried(false);
  };

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-end gap-3">
        <div className="min-w-[200px] flex-1">
          <label htmlFor={`${id}-version`} className="mb-1.5 block text-sm font-medium">
            Answers
          </label>
          <select id={`${id}-version`} value={index} onChange={(e) => setIndex(Number(e.target.value))} className={`${inputClass} h-10`}>
            {versions.map((_, i) => (
              <option key={i} value={i}>
                {versionLabel(versions, i)}
                {i === versions.length - 1 && versions.length > 1 ? " (latest)" : ""}
              </option>
            ))}
          </select>
        </div>
        <Button
          variant="secondary"
          disabled={!!record.updateRequestedOn}
          onClick={() => {
            setRecord(requestUpdate(record, today));
            setJustAsked(true);
          }}
        >
          Ask for an update
        </Button>
        {record.updateRequestedOn ? (
          <p role="status" className="w-full text-sm text-muted">
            {justAsked ? "Asked today. " : `Asked on ${dayMonth(record.updateRequestedOn)}. `}
            The request reaches {firstName}&apos;s Arcwell app once the app is connected. Their new answers are added as a new version; these stay here as history.
          </p>
        ) : null}
      </Card>

      {flags.length ? (
        <Card className="space-y-3">
          <p className="flex items-center gap-2 text-md font-semibold text-brandInk">
            <FlagIcon /> {flags.length} {flags.length === 1 ? "red flag" : "red flags"} in the latest answers
          </p>
          <RedFlagList flags={flags} />
          <ClearanceStatus flags={flags} cleared={cleared} clearance={clearance} />
          {!cleared || editing ? (
            <form
              className="grid grid-cols-1 gap-3 border-t border-line pt-3 sm:grid-cols-[180px_minmax(0,1fr)]"
              onSubmit={(e) => {
                e.preventDefault();
                saveClearance();
              }}
              noValidate
            >
              <p className="text-base font-medium sm:col-span-2">Cleared by doctor</p>
              <Field id={`${id}-date`} label="Date" error={errors.date}>
                <input type="date" max={today} value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} className={`${inputClass} h-10`} {...describe(`${id}-date`, errors.date)} />
              </Field>
              <Field id={`${id}-note`} label="Note" hint="Who cleared them, and anything to avoid" error={errors.note}>
                <input value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} placeholder="Dr. Rao, orthopaedic: no deep knee bends for 6 weeks" className={`${inputClass} h-10`} {...describe(`${id}-note`, errors.note, "Who cleared them, and anything to avoid")} />
              </Field>
              <div className="flex gap-2 sm:col-span-2">
                <Button type="submit" variant="secondary">
                  Save clearance
                </Button>
                {editing ? (
                  <Button variant="quiet" onClick={() => setEditing(false)}>
                    Cancel
                  </Button>
                ) : null}
              </div>
            </form>
          ) : (
            <Button variant="quiet" className="px-2" onClick={() => setEditing(true)}>
              Record a new clearance
            </Button>
          )}
        </Card>
      ) : null}

      {previous ? (
        <Card>
          <p className="text-md font-semibold">What changed since {dayMonth(previous.submittedOn)}</p>
          {changes.length === 0 ? (
            <p className="mt-1 text-base text-muted">Nothing: the same answers as before.</p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {changes.map((c) => (
                <li key={`${c.section}-${c.label}`} className="py-2 text-base">
                  <span className="text-muted">
                    {c.section} · {c.label}:
                  </span>{" "}
                  <span className="text-muted line-through decoration-[var(--text-faint)]">
                    <span className="sr-only">was </span>
                    {c.before}
                  </span>{" "}
                  <span className="font-medium">
                    <span className="sr-only">now </span>
                    {c.after}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {intakeGroups(shown.answers).map((g) => (
          <Card key={g.title} className="p-0">
            <h3 className="border-b border-line px-5 py-3 text-md font-semibold">{g.title}</h3>
            <dl className="divide-y divide-line">
              {g.rows.map((r) => (
                <div key={r.label} className="flex justify-between gap-4 px-5 py-2.5 text-base">
                  <dt className="text-muted">{r.label}</dt>
                  <dd className={`text-right ${r.value === "Yes" && g.key === "readiness" ? "font-semibold text-brandInk" : ""}`}>{r.value}</dd>
                </div>
              ))}
            </dl>
          </Card>
        ))}
      </div>
    </div>
  );
}
