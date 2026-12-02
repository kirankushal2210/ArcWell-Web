"use client";

import { useState } from "react";
import {
  HALF_HOURS,
  WEEKDAY_NAMES,
  availabilityErrors,
  clock12,
  freeCount,
  nextDates,
  slotsFor,
  weeklyHours,
  type Availability,
} from "@/lib/booking";
import { isoLocal } from "@/lib/domain";
import { nowStamp } from "@/lib/pipeline";
import { useAvailability, useUnsavedGuard } from "./hooks";
import { Button, Card, SectionTitle, inputClass } from "./ui";
import { Icon } from "./icons";

const LENGTHS = [15, 20, 30, 45, 60];
const BUFFERS = [0, 5, 10, 15, 30];
const NOTICE = [
  { h: 2, label: "2 hours" },
  { h: 12, label: "12 hours" },
  { h: 24, label: "1 day" },
  { h: 48, label: "2 days" },
];

/**
 * Settings › Calendar: the weekly hours when people can book calls, how long each kind of call
 * is, and whether the coach page offers a free call. Saved in this browser until the backend
 * stores it and syncs Google Calendar.
 */
export function CalendarSettings({ sample }: { sample: Availability }) {
  const [saved, save] = useAvailability(sample);
  const [draft, setDraft] = useState<Availability | null>(null);
  const [notice, setNotice] = useState("");
  const a = draft ?? saved;
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);
  const errors = availabilityErrors(a);
  const hasErrors = Object.keys(errors).length > 0;
  const week = weeklyHours(a);
  const today = isoLocal(new Date());
  const sales = a.types.find((t) => t.key === "sales");
  const nextWeekFree = nextDates(today, 7).reduce((n, d) => n + freeCount(slotsFor(d, a, sales?.minutes ?? 20, [], nowStamp())), 0);

  const edit = (patch: Partial<Availability>) => {
    setDraft({ ...a, ...patch });
    setNotice("");
  };
  const setDay = (i: number, patch: Partial<Availability["days"][number]>) => edit({ days: a.days.map((d, k) => (k === i ? { ...d, ...patch } : d)) });

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
        <p className="mt-6 max-w-2xl text-md text-muted">
          Set the hours when leads and clients can book a call with you. Booked calls show on the lead, in the calls calendar and on Today.
        </p>

        <SectionTitle right={<span className="tnum font-mono text-sm text-muted">{week.days} days · {week.hours} h a week</span>}>Weekly hours</SectionTitle>
        <Card className="divide-y divide-line p-0">
          {a.days.map((d, i) => (
            <div key={WEEKDAY_NAMES[i]} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <label className="flex w-36 items-center gap-2.5 text-base font-medium">
                <input type="checkbox" checked={d.on} onChange={(e) => setDay(i, { on: e.target.checked })} className="h-4 w-4 accent-[var(--brand)]" />
                {WEEKDAY_NAMES[i]}
              </label>
              {d.on ? (
                <div className="flex flex-wrap items-center gap-2">
                  <label>
                    <span className="sr-only">{WEEKDAY_NAMES[i]} from</span>
                    <select value={d.from} onChange={(e) => setDay(i, { from: e.target.value })} aria-invalid={errors[i] ? true : undefined} aria-describedby={errors[i] ? `hours-${i}-error` : undefined} className={`${inputClass} h-10 w-32`}>
                      {HALF_HOURS.map((t) => (
                        <option key={t} value={t}>
                          {clock12(t)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <span className="text-muted">to</span>
                  <label>
                    <span className="sr-only">{WEEKDAY_NAMES[i]} to</span>
                    <select value={d.to} onChange={(e) => setDay(i, { to: e.target.value })} aria-invalid={errors[i] ? true : undefined} aria-describedby={errors[i] ? `hours-${i}-error` : undefined} className={`${inputClass} h-10 w-32`}>
                      {HALF_HOURS.map((t) => (
                        <option key={t} value={t}>
                          {clock12(t)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {errors[i] ? (
                    <p id={`hours-${i}-error`} className="w-full text-sm text-danger sm:w-auto">
                      {errors[i]}
                    </p>
                  ) : null}
                </div>
              ) : (
                <span className="text-base text-muted">No calls</span>
              )}
            </div>
          ))}
        </Card>

        <SectionTitle>Calls</SectionTitle>
        <Card className="space-y-4">
          {a.types.map((t, k) => (
            <div key={t.key} className="flex flex-wrap items-end gap-3">
              <label className="min-w-[200px] flex-1">
                <span className="mb-1.5 block text-sm font-medium">{t.key === "sales" ? "Call with a new lead" : "Call with a client"}</span>
                <input value={t.name} onChange={(e) => edit({ types: a.types.map((x, j) => (j === k ? { ...x, name: e.target.value } : x)) })} className={`${inputClass} h-10`} />
              </label>
              <label>
                <span className="mb-1.5 block text-sm font-medium">Length</span>
                <select value={t.minutes} onChange={(e) => edit({ types: a.types.map((x, j) => (j === k ? { ...x, minutes: Number(e.target.value) } : x)) })} className={`${inputClass} h-10 w-32`}>
                  {LENGTHS.map((m) => (
                    <option key={m} value={m}>
                      {m} minutes
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ))}
          <div className="flex flex-wrap gap-3">
            <label>
              <span className="mb-1.5 block text-sm font-medium">Break after each call</span>
              <select value={a.bufferMin} onChange={(e) => edit({ bufferMin: Number(e.target.value) })} className={`${inputClass} h-10 w-40`}>
                {BUFFERS.map((m) => (
                  <option key={m} value={m}>
                    {m ? `${m} minutes` : "None"}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-medium">Book at least</span>
              <select value={a.noticeHours} onChange={(e) => edit({ noticeHours: Number(e.target.value) })} className={`${inputClass} h-10 w-40`}>
                {NOTICE.map((n) => (
                  <option key={n.h} value={n.h}>
                    {n.label} ahead
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="flex items-start gap-2.5 text-base">
            <input type="checkbox" checked={a.onCoachPage} onChange={(e) => edit({ onCoachPage: e.target.checked })} className="mt-1 h-4 w-4 accent-[var(--brand)]" />
            <span>
              Let people applying on your coach page pick a free call
              <span className="block text-sm text-muted">The call is added to their lead, and the lead moves to Call booked.</span>
            </span>
          </label>
        </Card>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button
            disabled={!dirty || hasErrors}
            onClick={() => {
              if (!draft) return;
              save(draft);
              setDraft(null);
              setNotice("Saved. New bookings use these hours.");
            }}
          >
            Save hours
          </Button>
          {dirty ? (
            <Button variant="quiet" onClick={() => setDraft(null)}>
              Discard changes
            </Button>
          ) : null}
          {hasErrors ? <span className="text-sm text-danger">Fix the hours marked above to save.</span> : null}
          {notice ? (
            <span role="status" className="inline-flex items-center gap-1.5 text-sm font-medium text-success">
              <Icon name="check" size={14} /> {notice}
            </span>
          ) : null}
        </div>
      </div>

      <aside className="xl:pt-[88px]">
        <Card>
          <p className="text-md font-semibold">Next 7 days</p>
          <p className="mt-1 text-base text-muted">
            <span className="tnum font-mono font-medium text-ink">{nextWeekFree}</span> start times for a {sales?.minutes ?? 20}-minute call, before anything is booked.
          </p>
          <p className="mt-4 text-sm text-muted">
            Coming with the backend: sync with Google Calendar so busy times block these hours, and reminders to both sides before each call.
          </p>
        </Card>
      </aside>
    </div>
  );
}
