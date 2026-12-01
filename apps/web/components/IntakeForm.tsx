"use client";

import { useId } from "react";
import { INTAKE_SECTIONS, MAX_CUSTOM_QUESTIONS, customQuestionError, shownSections, type IntakeSectionKey } from "@/lib/intake";
import { Button, Card, inputClass } from "./ui";
import { Icon } from "./icons";

export type IntakeSetup = { off: IntakeSectionKey[]; custom: string[] };
export const DEFAULT_INTAKE_SETUP: IntakeSetup = { off: [], custom: [] };

/**
 * The coach's preview of the intake a client fills in the Arcwell app. Safety sections are
 * always asked; the others can be switched off, and the coach can add up to five questions.
 */
export function IntakeForm({ clientName, value, onChange }: { clientName: string; value: IntakeSetup; onChange: (v: IntakeSetup) => void }) {
  const id = useId();
  const name = clientName.trim().split(" ")[0] || "Your client";
  const typed = value.custom.filter((q) => q.trim());
  const error = customQuestionError(typed);
  const shown = shownSections(value.off);
  const toggle = (key: IntakeSectionKey) =>
    onChange({ ...value, off: value.off.includes(key) ? value.off.filter((k) => k !== key) : [...value.off, key] });
  const setQuestion = (i: number, q: string) => onChange({ ...value, custom: value.custom.map((x, n) => (n === i ? q : x)) });

  return (
    <Card className="mt-5">
      <h3 className="text-md font-semibold">The intake {name} fills in the app</h3>
      <p className="mt-1 text-base text-muted">
        Asked in the Arcwell app when they join, after the invite. Health, readiness and injuries are always asked, so red flags reach you before the first plan.
      </p>

      <ul className="mt-4 divide-y divide-line rounded-lg border border-line">
        {INTAKE_SECTIONS.map((s) => {
          const on = !value.off.includes(s.key);
          return (
            <li key={s.key} className="px-4 py-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className={`text-base font-medium ${on ? "" : "text-muted line-through decoration-[var(--text-faint)]"}`}>{s.title}</p>
                  <p className="text-sm text-muted">
                    {s.about} · {s.questions.length} {s.questions.length === 1 ? "question" : "questions"}
                  </p>
                </div>
                {s.optional ? (
                  <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                    <input type="checkbox" checked={on} onChange={() => toggle(s.key)} className="h-4 w-4 accent-[var(--text)]" />
                    Ask<span className="sr-only"> the {s.title} section</span>
                  </label>
                ) : (
                  <span className="text-sm text-muted">Always asked</span>
                )}
              </div>
              <details className="mt-1 text-sm">
                <summary className="cursor-pointer text-muted hover:text-ink">
                  See the questions<span className="sr-only"> in {s.title}</span>
                </summary>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-ink">
                  {s.questions.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              </details>
            </li>
          );
        })}
      </ul>

      <div className="mt-5">
        <p className="text-base font-medium">Your own questions</p>
        <p className="text-sm text-muted">Up to {MAX_CUSTOM_QUESTIONS}, asked at the end. For example: &ldquo;Which gym do you go to?&rdquo;</p>
        {value.custom.length ? (
          <ol className="mt-2 space-y-2">
            {value.custom.map((q, i) => (
              <li key={i} className="flex gap-2">
                <label htmlFor={`${id}-q${i}`} className="sr-only">
                  Your question {i + 1}
                </label>
                <input id={`${id}-q${i}`} value={q} onChange={(e) => setQuestion(i, e.target.value)} placeholder="Type a question" className={`${inputClass} h-10`} />
                <Button variant="quiet" className="px-2" aria-label={`Remove question ${i + 1}`} onClick={() => onChange({ ...value, custom: value.custom.filter((_, n) => n !== i) })}>
                  <Icon name="close" size={14} />
                </Button>
              </li>
            ))}
          </ol>
        ) : null}
        {error ? (
          <p role="alert" className="mt-2 text-sm text-danger">
            {error}
          </p>
        ) : null}
        <Button variant="secondary" className="mt-2" disabled={value.custom.length >= MAX_CUSTOM_QUESTIONS} onClick={() => onChange({ ...value, custom: [...value.custom, ""] })}>
          <Icon name="plus" size={14} /> Add a question
        </Button>
        {value.custom.length >= MAX_CUSTOM_QUESTIONS ? <p className="mt-1 text-sm text-muted">That&apos;s the most: {MAX_CUSTOM_QUESTIONS} questions.</p> : null}
      </div>

      <p className="mt-4 border-t border-line pt-3 text-sm text-muted" role="status">
        {name} will see {shown.length} of {INTAKE_SECTIONS.length} sections{typed.length ? ` and ${typed.length} of your questions` : ""}. These choices apply once the app is connected; empty questions are left out.
      </p>
    </Card>
  );
}
