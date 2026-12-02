"use client";

import type { CoachPage, PageSectionKey } from "@/lib/data";
import Link from "next/link";
import { SECTION_LABELS, inr, visibleSections } from "@/lib/domain";
import { visibleCards, type StoryCard } from "@/lib/stories";
import { ApplicationForm } from "./ApplicationForm";
import type { Availability } from "@/lib/booking";
import { Avatar, buttonClass } from "./ui";
import { Icon } from "./icons";
import { BrandMark } from "./BrandMark";
import { ResultCard } from "./StoryVisuals";
import { useSavedStories } from "./StoryStore";

const STEPS = [
  { title: "Apply", body: "Two minutes, right here. Tell me your goal and how you live." },
  { title: "A short call", body: "We talk on WhatsApp or phone to see if we're a good fit." },
  { title: "Join in the Arcwell app", body: "You get your plan in the app and log every workout and meal." },
  { title: "Transformation, then maintenance", body: "Weekly check-ins keep us on track, and a maintenance phase keeps the result." },
];

/**
 * A coach's public page: what prospects see when they tap the link in the coach's bio. Used
 * by the public route and by the editor's preview, so both always match.
 */
export function CoachPageView({
  page,
  coachName,
  source = "Coach page",
  preview = false,
  stories = [],
  availability,
  busy,
}: {
  page: CoachPage;
  coachName: string;
  source?: string;
  preview?: boolean;
  /** Agreed stories only, already privacy-applied; switched-off ones are hidden here. */
  stories?: StoryCard[];
  /** The coach's call hours and booked calls, so applicants can pick a free call. */
  availability?: Availability;
  busy?: { at: string; minutes: number }[];
}) {
  const first = coachName.split(" ")[0] ?? coachName;
  const sections = visibleSections(page);
  const saved = useSavedStories();
  const results = visibleCards(stories, saved);

  const render: Record<PageSectionKey, () => React.ReactNode> = {
    about: () => (
      <Section key="about" title={`About ${first}`}>
        <p className="text-md leading-7 text-ink">{page.bio}</p>
        {page.qualifications.length ? (
          <ul className="mt-4 space-y-2">
            {page.qualifications.map((q) => (
              <li key={q} className="flex items-start gap-2 text-base">
                <Icon name="check" size={15} className="mt-0.5 shrink-0 text-success" />
                {q}
              </li>
            ))}
          </ul>
        ) : null}
      </Section>
    ),
    // Results come from transformation stories the client agreed to share. With none the
    // public page leaves the section out rather than showing an empty box.
    results: () =>
      results.length ? (
        <Section key="results" title="Results">
          <div className="cq-cols-2 grid grid-cols-1 gap-3">
            {results.map((c) => (
              <ResultCard key={c.id} card={c} />
            ))}
          </div>
        </Section>
      ) : preview ? (
        <Section key="results" title="Results">
          <p className="rounded-xl border border-dashed border-strong p-4 text-base text-muted">
            Stories your clients agreed to share appear here on your public page. Choose which ones in{" "}
            <Link href="/coach/business?tab=stories" className="font-medium text-brandInk underline-offset-2 hover:underline">
              Business, Stories
            </Link>
            . With none switched on, this section stays hidden.
          </p>
        </Section>
      ) : null,
    how: () => (
      <Section key="how" title="How it works">
        <ol className="space-y-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span className="tnum grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink font-mono text-sm font-medium text-card">{i + 1}</span>
              <span>
                <span className="block text-md font-semibold">{s.title}</span>
                <span className="block text-base text-muted">{s.body}</span>
              </span>
            </li>
          ))}
        </ol>
      </Section>
    ),
    packages: () =>
      page.packages.length ? (
        <Section key="packages" title="Packages">
          <div className="cq-cols-2 grid grid-cols-1 gap-3">
            {page.packages.map((p) => (
              <div key={p.name} className="rounded-xl border border-line bg-card p-4 shadow-sm">
                <p className="text-md font-semibold">{p.name}</p>
                <p className="mt-1 flex items-baseline gap-2">
                  <span className="tnum font-mono text-2xl font-medium">{inr(p.priceInr)}</span>
                  <span className="tnum font-mono text-sm text-muted">{p.weeks} weeks</span>
                </p>
                <ul className="mt-3 space-y-1.5">
                  {p.includes.map((x) => (
                    <li key={x} className="flex items-start gap-2 text-base text-muted">
                      <Icon name="check" size={14} className="mt-1 shrink-0 text-success" />
                      {x}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>
      ) : null,
    faq: () =>
      page.faq.length ? (
        <Section key="faq" title={SECTION_LABELS.faq}>
          <div className="divide-y divide-line rounded-xl border border-line bg-card">
            {page.faq.map((f) => (
              <details key={f.q} className="group px-4 py-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-md font-medium">
                  {f.q}
                  <Icon name="chevron" size={15} className="shrink-0 text-muted transition-transform duration-[120ms] ease-quiet group-open:rotate-90" />
                </summary>
                <p className="mt-2 text-base text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </Section>
      ) : null,
  };

  return (
    <div className="cq bg-bg text-ink">
      <div className="cq-roomy mx-auto max-w-2xl px-4 pb-12 pt-8">
        <header>
          <div className="flex items-center gap-3">
            <Avatar name={coachName} size={56} />
            <div className="min-w-0">
              <p className="text-lg font-semibold">{coachName}</p>
              <p className="text-sm text-muted">Online coach</p>
            </div>
          </div>
          {/* Inside the editor the page already has its own h1, so the preview uses h2. */}
          {preview ? <h2 className="mt-6 text-3xl font-semibold tracking-[-0.03em]">{page.headline}</h2> : <h1 className="mt-6 text-3xl font-semibold tracking-[-0.03em]">{page.headline}</h1>}
          <p className="mt-3 text-lg leading-7 text-muted">{page.promise}</p>
          {page.focus.length ? (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Coaching focus">
              {page.focus.map((f) => (
                <li key={f} className="rounded-full bg-surface px-3 py-1 text-sm">
                  {f}
                </li>
              ))}
            </ul>
          ) : null}
          <a href="#apply" className={`${buttonClass("primary")} mt-6 h-11 w-full text-md`}>
            Apply to coach with {first}
          </a>
        </header>

        {sections.map((key) => render[key]())}

        <section id="apply" aria-labelledby="apply-title" className="mt-10 scroll-mt-6 rounded-2xl border border-line bg-card p-5 shadow-sm">
          <h2 id="apply-title" className="text-xl font-semibold">
            Apply
          </h2>
          <p className="mb-5 mt-1 text-base text-muted">A few questions so {first} can see how to help.</p>
          <ApplicationForm page={page} coachName={coachName} source={source} preview={preview} availability={availability} busy={busy} />
        </section>

        <footer className="mt-10 flex items-center justify-center gap-2 text-sm text-faint">
          <BrandMark size={18} /> Coaching runs on Arcwell
        </footer>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const id = `sec-${title.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  return (
    <section aria-labelledby={id} className="mt-10">
      <h2 id={id} className="mb-3 text-xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** What the public link shows while the coach isn't taking clients. */
export function CoachPageClosed({ coachName }: { coachName: string }) {
  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center">
      <Avatar name={coachName} size={56} />
      <h1 className="mt-4 text-2xl font-semibold">{coachName} isn&apos;t taking new clients right now</h1>
      <p className="mt-2 text-base text-muted">Check back soon, or message {coachName.split(" ")[0]} if you were sent this link directly.</p>
    </div>
  );
}
