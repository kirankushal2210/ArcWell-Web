"use client";

import { useEffect, useRef, useState } from "react";
import type { CoachPage } from "@/lib/data";
import {
  APPLICATIONS_KEY,
  EXTRA_QUESTIONS,
  parseApplications,
  validateApplication,
  type Answers,
  type Application,
} from "@/lib/domain";
import { Button, Field, describe, inputClass } from "./ui";
import { Icon } from "./icons";
import { useAvailability, useOnline } from "./hooks";
import { SlotPicker } from "./SlotPicker";
import { WEEKDAY_NAMES, clock12, weekdayOf, type Availability } from "@/lib/booking";
import { longDate, isoLocal } from "@/lib/domain";
import { nowStamp } from "@/lib/pipeline";

type Errors = Partial<Record<keyof Answers, string>>;

const DRAFT_KEY = (handle: string) => `arcwell.application-draft.${handle}`;

/** Used when no call hours are passed in, e.g. the preview in Settings: no call step. */
const NO_HOURS: Availability = { days: Array.from({ length: 7 }, () => ({ on: false, from: "09:00", to: "17:00" })), types: [], bufferMin: 0, noticeHours: 0, onCoachPage: false };

/**
 * The application on a coach's public page. Answers are kept in this tab while typing, so a
 * dropped connection or a reload loses nothing. Sent applications wait in this browser for the
 * coach's leads board until the backend stores them.
 */
export function ApplicationForm({
  page,
  coachName,
  source,
  preview = false,
  availability: sampleHours,
  busy = [],
}: {
  page: CoachPage;
  coachName: string;
  source: string;
  preview?: boolean;
  /** The coach's call hours; when they offer calls on this page, applicants can pick one. */
  availability?: Availability;
  /** Calls already booked, so their times show as taken. */
  busy?: { at: string; minutes: number }[];
}) {
  const online = useOnline();
  const [hours] = useAvailability(sampleHours ?? NO_HOURS);
  const offersCall = !!sampleHours && hours.onCoachPage;
  const sales = hours.types.find((t) => t.key === "sales");
  const [wantCall, setWantCall] = useState(false);
  const [call, setCall] = useState<string | null>(null);
  const [callError, setCallError] = useState(false);
  const first = coachName.split(" ")[0];
  const [answers, setAnswers] = useState<Answers>({});
  const [errors, setErrors] = useState<Errors>({});
  const [consent, setConsent] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const [state, setState] = useState<"editing" | "waiting" | "sent">("editing");
  const formRef = useRef<HTMLFormElement>(null);

  // Bring back answers typed earlier in this tab.
  useEffect(() => {
    if (preview) return;
    try {
      const raw = window.sessionStorage.getItem(DRAFT_KEY(page.handle));
      if (raw) setAnswers(JSON.parse(raw) as Answers);
    } catch {
      // Storage can be unavailable; the form still works.
    }
  }, [page.handle, preview]);

  const set = (k: keyof Answers, v: string) => {
    const next = { ...answers, [k]: v };
    setAnswers(next);
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
    if (preview) return;
    try {
      window.sessionStorage.setItem(DRAFT_KEY(page.handle), JSON.stringify(next));
    } catch {
      // See above.
    }
  };

  const deliver = () => {
    if (!preview) {
      const app: Application = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: new Date().toISOString(), source, answers, ...(wantCall && call ? { call } : {}) };
      try {
        const list = parseApplications(window.localStorage.getItem(APPLICATIONS_KEY));
        window.localStorage.setItem(APPLICATIONS_KEY, JSON.stringify([...list, app]));
        window.sessionStorage.removeItem(DRAFT_KEY(page.handle));
      } catch {
        // Nothing more to do without storage; the thank-you still shows.
      }
    }
    setState("sent");
  };

  // An application held while offline goes as soon as the connection is back.
  useEffect(() => {
    if (state === "waiting" && online) deliver();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, state]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const found = validateApplication(answers, page);
    setErrors(found);
    setConsentError(!consent);
    const missingCall = wantCall && !call;
    setCallError(missingCall);
    const firstBad = Object.keys(found)[0] ?? (missingCall ? "call" : null) ?? (!consent ? "consent" : null);
    if (firstBad) {
      formRef.current?.querySelector<HTMLElement>(`#ap-${firstBad}`)?.focus();
      return;
    }
    if (!online) setState("waiting");
    else deliver();
  };

  if (state === "sent") {
    return (
      <div className="rounded-xl border border-success bg-tintSuccess p-6 text-center" role="status">
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-card text-success" aria-hidden>
          <Icon name="check" size={20} />
        </span>
        <p className="mt-3 text-lg font-semibold text-ink">Application sent</p>
        {wantCall && call ? (
          <p className="mt-1 text-base text-ink">
            Your free call: {WEEKDAY_NAMES[weekdayOf(call.slice(0, 10))]} {longDate(call.slice(0, 10))} at {clock12(call.slice(11, 16))}.
          </p>
        ) : null}
        <p className="mt-1 text-base text-muted">
          {first} will message you on WhatsApp {page.replyWithin}
          {answers.phone ? ` at ${answers.phone}` : ""}. If you&apos;re a good fit, you&apos;ll join through the Arcwell app.
        </p>
        {preview ? <p className="mt-3 text-sm text-muted">Preview only: nothing was sent.</p> : null}
        {preview ? (
          <Button variant="secondary" className="mt-4" onClick={() => setState("editing")}>
            Back to the form
          </Button>
        ) : null}
      </div>
    );
  }

  const text = (k: keyof Answers, label: string, opts: { type?: string; optional?: boolean; hint?: string; placeholder?: string; inputMode?: "numeric" | "tel" | "email" } = {}) => (
    <Field id={`ap-${k}`} label={label} hint={opts.hint} error={errors[k]} optional={opts.optional}>
      <input
        {...describe(`ap-${k}`, errors[k], opts.hint)}
        type={opts.type ?? "text"}
        inputMode={opts.inputMode}
        value={answers[k] ?? ""}
        onChange={(e) => set(k, e.target.value)}
        placeholder={opts.placeholder}
        className={`${inputClass} h-11`}
        autoComplete={k === "name" ? "name" : k === "phone" ? "tel" : k === "email" ? "email" : k === "city" ? "address-level2" : "off"}
      />
    </Field>
  );

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="space-y-4" aria-label={`Apply to coach with ${first}`}>
      {state === "waiting" ? (
        <p className="rounded-lg border border-warning bg-tintWarning px-3 py-2 text-sm text-warning" role="status">
          You&apos;re offline. Your answers are kept, and your application sends as soon as you&apos;re back online.
        </p>
      ) : null}
      {text("name", "Your name", { placeholder: "Full name" })}
      <div className="cq-cols-2 grid grid-cols-1 gap-4">
        {text("phone", "WhatsApp number", { type: "tel", inputMode: "tel", placeholder: "98765 43210" })}
        {text("email", "Email", { type: "email", inputMode: "email", optional: true })}
      </div>
      <div className="grid grid-cols-2 gap-4">
        {text("age", "Age", { inputMode: "numeric" })}
        {text("city", "City")}
      </div>
      <Field id="ap-goal" label="Your goal" error={errors.goal}>
        <textarea
          {...describe("ap-goal", errors.goal)}
          value={answers.goal ?? ""}
          onChange={(e) => set("goal", e.target.value)}
          rows={2}
          placeholder="Lose 8 kg before my wedding in March"
          className={`${inputClass} resize-y py-2.5 leading-6`}
        />
      </Field>

      {page.questions
        .filter((q) => q.on)
        .map((q) => {
          const spec = EXTRA_QUESTIONS[q.key];
          const id = `ap-${q.key}`;
          if (spec.kind === "choice") {
            return (
              <fieldset key={q.key} aria-describedby={errors[q.key] ? `${id}-error` : undefined}>
                <legend className="mb-1.5 flex items-baseline gap-1.5 text-sm font-medium">
                  {spec.label}
                  {!q.required ? <span className="font-normal text-faint">optional</span> : null}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {spec.options.map((o, i) => {
                    const on = answers[q.key] === o;
                    return (
                      <label
                        key={o}
                        className={`cursor-pointer rounded-full border px-3 py-1.5 text-base transition-colors duration-[120ms] ease-quiet focus-within:ring-2 focus-within:ring-[var(--focus)] ${
                          on ? "border-brand bg-tintBrand font-medium text-brandInk" : "border-line bg-card text-ink hover:border-strong"
                        }`}
                      >
                        <input type="radio" id={i === 0 ? id : undefined} name={id} value={o} checked={on} onChange={() => set(q.key, o)} className="sr-only" />
                        {o}
                      </label>
                    );
                  })}
                </div>
                {errors[q.key] ? (
                  <p id={`${id}-error`} className="mt-1.5 text-sm text-danger">
                    {errors[q.key]}
                  </p>
                ) : null}
              </fieldset>
            );
          }
          if (spec.kind === "long") {
            return (
              <Field key={q.key} id={id} label={spec.label} hint={spec.hint} error={errors[q.key]} optional={!q.required}>
                <textarea {...describe(id, errors[q.key], spec.hint)} value={answers[q.key] ?? ""} onChange={(e) => set(q.key, e.target.value)} rows={3} className={`${inputClass} resize-y py-2.5 leading-6`} />
              </Field>
            );
          }
          return <div key={q.key}>{text(q.key, spec.label, { optional: !q.required, inputMode: spec.kind === "number" ? "numeric" : undefined, hint: spec.hint })}</div>;
        })}

      {offersCall ? (
        <fieldset id="ap-call" tabIndex={-1} className="rounded-lg border border-line p-3 outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]">
          <legend className="px-1 text-sm font-medium">
            Free call with {first} <span className="font-normal text-faint">optional</span>
          </legend>
          {!wantCall ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-base text-muted">
                Pick a time for a {sales?.minutes ?? 20}-minute call now, so you don&apos;t have to wait for a reply.
              </p>
              <Button variant="secondary" onClick={() => setWantCall(true)}>
                Pick a time
              </Button>
            </div>
          ) : (
            <>
              <SlotPicker
                availability={hours}
                minutes={sales?.minutes ?? 20}
                busy={busy}
                today={isoLocal(new Date())}
                now={nowStamp()}
                value={call}
                onChange={(s) => {
                  setCall(s);
                  setCallError(false);
                }}
                label="Free call time"
              />
              {callError ? (
                <p className="mt-2 text-sm text-danger" role="alert">
                  Pick a time, or choose &ldquo;No call for now&rdquo;.
                </p>
              ) : null}
              <button
                type="button"
                className="mt-2 text-sm font-medium text-muted hover:text-brandInk"
                onClick={() => {
                  setWantCall(false);
                  setCall(null);
                  setCallError(false);
                }}
              >
                No call for now
              </button>
            </>
          )}
        </fieldset>
      ) : null}

      <div>
        <label className="flex items-start gap-2.5 text-base">
          <input
            id="ap-consent"
            type="checkbox"
            checked={consent}
            onChange={(e) => {
              setConsent(e.target.checked);
              setConsentError(false);
            }}
            aria-invalid={consentError ? true : undefined}
            aria-describedby={consentError ? "ap-consent-error" : undefined}
            className="mt-1 h-4 w-4 accent-[var(--brand)]"
          />
          <span>
            {first} may contact me on WhatsApp, phone or email about coaching.
          </span>
        </label>
        {consentError ? (
          <p id="ap-consent-error" className="mt-1.5 text-sm text-danger">
            Tick this so {first} can reply to you.
          </p>
        ) : null}
      </div>

      <Button type="submit" className="h-11 w-full text-md" disabled={state === "waiting"}>
        {state === "waiting" ? "Waiting for a connection…" : "Send my application"}
      </Button>
      <p className="text-center text-sm text-muted">
        Takes about two minutes. {first} replies {page.replyWithin}.
      </p>
    </form>
  );
}
