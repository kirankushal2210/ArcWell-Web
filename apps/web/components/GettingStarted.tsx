"use client";

import Link from "next/link";
import { useState } from "react";
import { SETUP_COOKIE, type SetupState } from "@/lib/domain";
import { Icon } from "./icons";

const STEPS = [
  { id: "page", label: "Make your coach page", hint: "The link for your Instagram bio", href: "/coach/settings?tab=page" },
  { id: "client", label: "Add your first client", hint: "About a minute", href: "/coach/get-started" },
  { id: "plan", label: "Build a workout plan", hint: "Start from a template", href: "/coach/plans" },
  { id: "invite", label: "Invite them to the Arcwell app", hint: "They log every workout and meal", href: "/coach/get-started" },
];

/**
 * Four setup steps on Today. A step ticks itself off when the coach opens it, and the card
 * goes away once every step is done or the coach hides it. Kept in a cookie, so the server
 * draws the card (or leaves it out) on the first paint and nothing jumps.
 */
export function GettingStarted({ initial }: { initial: SetupState }) {
  const [state, setState] = useState<SetupState>(initial);
  const save = (next: SetupState) => {
    setState(next);
    document.cookie = `${SETUP_COOKIE}=${encodeURIComponent(JSON.stringify(next))}; path=/; max-age=31536000; samesite=lax`;
  };

  if (state.hidden || state.done.length >= STEPS.length) return null;
  const left = STEPS.length - state.done.length;

  return (
    <section aria-labelledby="gs-title" className="mb-6 rounded-xl border border-line bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="gs-title" className="text-lg font-semibold">
          Set up Arcwell
          <span className="tnum ml-2 text-sm font-normal text-muted">
            {state.done.length} of {STEPS.length} done
          </span>
        </h2>
        <button type="button" onClick={() => save({ ...state, hidden: true })} className="min-h-10 text-sm font-medium text-muted hover:text-ink">
          Hide
        </button>
      </div>
      <ol className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
        {STEPS.map((s, i) => {
          const done = state.done.includes(s.id);
          return (
            <li key={s.id}>
              <Link
                href={s.href}
                onClick={() => !done && save({ ...state, done: [...state.done, s.id] })}
                className={`flex h-full items-start gap-3 rounded-lg border p-3 transition-colors duration-[120ms] ease-quiet ${done ? "border-line bg-surface" : "border-line hover:border-brand"}`}
              >
                <span className={`tnum grid h-7 w-7 shrink-0 place-items-center rounded-full font-mono text-sm font-medium ${done ? "bg-success text-card" : "border border-strong text-muted"}`} aria-hidden>
                  {done ? <Icon name="check" size={14} /> : i + 1}
                </span>
                <span className="min-w-0">
                  <span className={`block text-base font-semibold ${done ? "text-muted line-through decoration-[var(--text-faint)]" : ""}`}>
                    {s.label}
                    {done ? <span className="sr-only"> (done)</span> : null}
                  </span>
                  <span className="block text-sm text-muted">{s.hint}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      <p className="sr-only" role="status">
        {left} setup {left === 1 ? "step" : "steps"} left
      </p>
    </section>
  );
}
