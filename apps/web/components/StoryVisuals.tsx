"use client";

import { useId } from "react";
import type { StoryConsent, StoryPhoto } from "@/lib/data";
import { longDate } from "@/lib/domain";
import { CONSENT_LABEL, VERIFIED_MARK, dayMonth, type StoryCard } from "@/lib/stories";
import { Icon } from "./icons";

/** The body outline used for progress photos until real images arrive (same as PhotoFrame). */
export const BODY_PATH = "M12 74V44l-4-16a6 6 0 0 1 5-7h22a6 6 0 0 1 5 7l-4 16v30M18 74V50m12 24V50";

/**
 * One progress photo on a story. With face blur on, the head is drawn blurred, exactly as the
 * downloaded image does it.
 */
export function StoryPhotoView({ photo, blur, caption, className = "" }: { photo: StoryPhoto | null; blur: boolean; caption: string; className?: string }) {
  const filter = `blur-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <figure className={`flex min-w-0 flex-col ${className}`}>
      <div className="grid flex-1 place-items-center rounded-lg bg-surface p-2 text-faint">
        {photo ? (
          <svg viewBox="0 0 48 80" className="h-full max-h-40 w-auto" fill="none" stroke="currentColor" strokeWidth={1.6} role="img" aria-label={`${photo.angle} photo from ${longDate(photo.date)}${blur ? ", face blurred" : ""}`}>
            <defs>
              <filter id={filter} x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="3" />
              </filter>
            </defs>
            {blur ? <circle cx="24" cy="10" r="9" fill="currentColor" stroke="none" filter={`url(#${filter})`} /> : <circle cx="24" cy="10" r="7" />}
            <path d={BODY_PATH} />
          </svg>
        ) : (
          <span className="p-3 text-center text-sm">No photo</span>
        )}
      </div>
      <figcaption className="tnum mt-1 text-center font-mono text-xs text-muted">
        {caption}
        {photo ? ` · ${dayMonth(photo.date)}` : ""}
      </figcaption>
    </figure>
  );
}

const CONSENT_STYLE: Record<StoryConsent, string> = {
  "not-asked": "bg-surface text-muted",
  asked: "bg-tintWarning text-warning",
  granted: "bg-tintSuccess text-success",
  declined: "bg-tintBrand text-brandInk",
};

/** The client's answer, always as a word as well as a colour. */
export function ConsentBadge({ consent, on }: { consent: StoryConsent; on?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-sm font-medium ${CONSENT_STYLE[consent]}`}>
      {CONSENT_LABEL[consent]}
      {on ? <span className="tnum font-mono text-xs opacity-80">{dayMonth(on)}</span> : null}
    </span>
  );
}

/** The verified mark printed on every story. */
export function VerifiedMark() {
  return (
    <p className="flex items-center gap-1.5 text-sm text-muted">
      <Icon name="check" size={14} className="text-success" />
      {VERIFIED_MARK}
    </p>
  );
}

/** A story as the public coach page shows it. */
export function ResultCard({ card }: { card: StoryCard }) {
  return (
    <article className="flex flex-col rounded-xl border border-line bg-card p-4 shadow-sm">
      {card.before && card.after ? (
        <div className="mb-3 grid h-40 grid-cols-2 gap-2">
          <StoryPhotoView photo={card.before} blur={card.blurFaces} caption="Before" />
          <StoryPhotoView photo={card.after} blur={card.blurFaces} caption="After" />
        </div>
      ) : null}
      <h3 className="text-md font-semibold">{card.name}</h3>
      <p className="text-sm text-muted">{card.goal}</p>
      {card.figures.length ? (
        <dl className="mt-3 grid grid-cols-2 gap-3">
          {card.figures.slice(0, 4).map((f) => (
            <div key={f.key}>
              <dt className="text-sm text-muted">{f.label}</dt>
              <dd className="tnum font-mono text-lg font-medium">{f.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {card.quote ? <blockquote className="mt-3 border-l-2 border-brand pl-3 text-base">&ldquo;{card.quote}&rdquo;</blockquote> : null}
      <div className="mt-auto pt-3">
        <VerifiedMark />
      </div>
    </article>
  );
}
