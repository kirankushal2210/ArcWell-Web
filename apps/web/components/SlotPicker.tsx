"use client";

import { useMemo, useState } from "react";
import { WEEKDAY_NAMES, WEEKDAY_SHORT, clock12, freeCount, nextDates, slotsFor, weekdayOf, type Availability } from "@/lib/booking";

/**
 * Pick a call time: a row of the next two weeks' dates with how many times are free, then the
 * free times on the chosen date. Taken times stay visible but can't be picked, so the coach's
 * day reads as a calendar. `value` is "yyyy-mm-ddTHH:MM".
 */
export function SlotPicker({
  availability,
  minutes,
  busy,
  today,
  now,
  value,
  onChange,
  days = 14,
  label,
}: {
  availability: Availability;
  minutes: number;
  busy: { at: string; minutes: number }[];
  today: string;
  now: string;
  value: string | null;
  onChange: (stamp: string) => void;
  days?: number;
  /** Names the group for screen readers, e.g. "Call time". */
  label: string;
}) {
  const dates = useMemo(() => nextDates(today, days), [today, days]);
  const perDate = useMemo(() => Object.fromEntries(dates.map((d) => [d, slotsFor(d, availability, minutes, busy, now)])), [dates, availability, minutes, busy, now]);
  const firstFree = dates.find((d) => freeCount(perDate[d] ?? []) > 0);
  const [date, setDate] = useState(value?.slice(0, 10) ?? firstFree ?? dates[0] ?? today);
  const slots = perDate[date] ?? [];
  const dayNum = (d: string) => Number(d.slice(8, 10));
  const month = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { month: "short" });

  if (!firstFree) {
    return (
      <p className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-base text-muted">
        No free times in the next {days} days. Add hours in Settings › Calendar.
      </p>
    );
  }

  return (
    <div role="group" aria-label={label}>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-2" role="group" aria-label="Date">
        {dates.map((d) => {
          const n = freeCount(perDate[d] ?? []);
          const on = d === date;
          return (
            <button
              key={d}
              type="button"
              aria-pressed={on}
              disabled={n === 0}
              onClick={() => setDate(d)}
              aria-label={`${WEEKDAY_NAMES[weekdayOf(d)]} ${dayNum(d)} ${month(d)}, ${n ? `${n} free ${n === 1 ? "time" : "times"}` : "no free times"}`}
              className={`flex w-14 shrink-0 flex-col items-center rounded-lg border px-1 py-1.5 transition-colors duration-[120ms] ease-quiet disabled:cursor-not-allowed disabled:opacity-40 ${
                on ? "border-ink bg-ink text-card" : "border-line bg-card hover:border-strong"
              }`}
            >
              <span className={`text-xs ${on ? "opacity-80" : "text-muted"}`}>{d === today ? "Today" : WEEKDAY_SHORT[weekdayOf(d)]}</span>
              <span className="tnum font-mono text-md font-medium">{dayNum(d)}</span>
              <span className={`text-2xs ${on ? "opacity-80" : n ? "text-success" : "text-muted"}`}>{n ? `${n} free` : "—"}</span>
            </button>
          );
        })}
      </div>
      {slots.length === 0 ? (
        <p className="py-3 text-base text-muted">No call hours on {WEEKDAY_NAMES[weekdayOf(date)]}s.</p>
      ) : (
        <div className="mt-1 grid grid-cols-3 gap-1.5 sm:grid-cols-4" role="group" aria-label={`Times on ${WEEKDAY_NAMES[weekdayOf(date)]} ${dayNum(date)} ${month(date)}`}>
          {slots.map((s) => {
            const stamp = `${date}T${s.time}`;
            const on = value === stamp;
            return (
              <button
                key={s.time}
                type="button"
                disabled={!s.free}
                aria-pressed={on}
                onClick={() => onChange(stamp)}
                aria-label={`${clock12(s.time)}${s.free ? "" : s.why === "booked" ? ", booked" : ", too soon to book"}`}
                className={`tnum rounded-lg border px-2 py-2 font-mono text-sm transition-colors duration-[120ms] ease-quiet [@media(pointer:coarse)]:min-h-11 ${
                  on
                    ? "border-brand bg-tintBrand font-medium text-brandInk"
                    : s.free
                      ? "border-line bg-card hover:border-strong"
                      : "cursor-not-allowed border-transparent bg-surface text-faint line-through"
                }`}
              >
                {clock12(s.time)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
