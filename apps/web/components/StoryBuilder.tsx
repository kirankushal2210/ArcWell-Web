"use client";

import { isoLocal } from "@/lib/domain";
import { useMemo, useState } from "react";
import type { Client, Measurement, PhotoSet, StoryPrivacy } from "@/lib/data";
import {
  PRIVACY_LABEL,
  TEMPLATES,
  canExportStory,
  canRequestConsent,
  consentBlockReason,
  dayMonth,
  displayName,
  editStory,
  photoChoices,
  photoKey,
  requestConsent,
  storyFigures,
  storyTimeline,
  templateProblems,
  withdrawConsent,
  type Story,
} from "@/lib/stories";
import { Dialog } from "./controls";
import { Button, Field, inputClass } from "./ui";
import { ConsentBadge, StoryPhotoView, VerifiedMark } from "./StoryVisuals";
import { FORMAT_SIZE, downloadStory, type StoryDrawModel, type StoryFormat } from "./StoryCanvas";
import { Icon } from "./icons";

const todayIso = () => isoLocal(new Date());
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "story";

/**
 * Turns a client's logged progress into a shareable card. Every figure comes from their logs;
 * nothing leaves Arcwell until the client agrees in the app.
 */
export function StoryBuilder({
  story: initial,
  client,
  measurements,
  photoSets,
  coachName,
  onSave,
  onClose,
}: {
  story: Story;
  client: Client;
  measurements: Measurement[];
  photoSets: PhotoSet[];
  coachName: string;
  onSave: (s: Story) => void;
  onClose: () => void;
}) {
  const [story, setStory] = useState(initial);
  const [done, setDone] = useState<string | null>(null);
  const first = client.name.split(" ")[0] ?? client.name;
  const { figures, missing } = useMemo(() => storyFigures(client, measurements), [client, measurements]);
  const timeline = useMemo(() => storyTimeline(client, measurements), [client, measurements]);
  const choices = useMemo(() => photoChoices(photoSets), [photoSets]);
  const problems = templateProblems(story, figures, photoSets, first);
  const blocked = consentBlockReason(story, first);
  const exportable = canExportStory(story) && problems.length === 0;
  const name = displayName(client.name, story.privacy);

  const update = (next: Story) => {
    setStory(next);
    setDone(null);
    onSave(next);
  };
  const edit = (patch: Parameters<typeof editStory>[1]) => update(editStory(story, patch));

  const model: StoryDrawModel = {
    coachName,
    name,
    goal: client.goal,
    template: story.template,
    figures,
    timeline,
    quote: story.quote.trim(),
    before: story.before,
    after: story.after,
    blurFaces: story.blurFaces,
  };

  const download = async (format: StoryFormat) => {
    if (!exportable) return; // Never without consent, even if the button were forced on.
    const ok = await downloadStory(format, model, slug(`${name} story`));
    const size = FORMAT_SIZE[format];
    setDone(ok ? `Saved the ${size.label} image (${size.w} × ${size.h}) to your downloads.` : "The image couldn't be made in this browser. Try again, or use another browser.");
  };

  const pickPhoto = (which: "before" | "after", key: string) => {
    const photo = choices.find((c) => photoKey(c) === key) ?? null;
    edit(which === "before" ? { before: photo } : { after: photo });
  };

  return (
    <Dialog title={`Story for ${client.name}`} onClose={onClose} wide>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-5">
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Template</legend>
            <div className="grid grid-cols-2 gap-2">
              {TEMPLATES.map((t) => (
                <label
                  key={t.key}
                  className={`flex min-h-16 cursor-pointer flex-col rounded-lg border px-3 py-2.5 transition-colors duration-[120ms] ease-quiet has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--focus)] ${
                    story.template === t.key ? "border-ink bg-surface" : "border-line hover:border-strong"
                  }`}
                >
                  <input type="radio" name="story-template" value={t.key} checked={story.template === t.key} onChange={() => edit({ template: t.key })} className="sr-only" />
                  <span className="text-base font-semibold">{t.label}</span>
                  <span className="text-sm text-muted">{t.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {story.template === "before-after" ? (
            choices.length ? (
              <div className="grid grid-cols-2 gap-3">
                {(["before", "after"] as const).map((which) => (
                  <Field key={which} id={`story-${which}`} label={which === "before" ? "Before photo" : "After photo"}>
                    <select id={`story-${which}`} value={story[which] ? photoKey(story[which]) : ""} onChange={(e) => pickPhoto(which, e.target.value)} className={`${inputClass} h-10`}>
                      <option value="">Choose</option>
                      {choices.map((c) => (
                        <option key={photoKey(c)} value={photoKey(c)}>
                          {dayMonth(c.date)} · {c.angle}
                        </option>
                      ))}
                    </select>
                  </Field>
                ))}
              </div>
            ) : null
          ) : null}

          <fieldset>
            <legend className="mb-2 text-sm font-medium">Name on the card</legend>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(PRIVACY_LABEL) as StoryPrivacy[]).map((p) => (
                <label
                  key={p}
                  className={`inline-flex min-h-10 cursor-pointer items-center rounded-full border px-3.5 text-base has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--focus)] ${
                    story.privacy === p ? "border-ink bg-ink font-semibold text-card" : "border-line hover:border-strong"
                  }`}
                >
                  <input type="radio" name="story-privacy" value={p} checked={story.privacy === p} onChange={() => edit({ privacy: p })} className="sr-only" />
                  {PRIVACY_LABEL[p]}: {displayName(client.name, p)}
                </label>
              ))}
            </div>
          </fieldset>

          <label className="flex cursor-pointer items-center justify-between gap-4">
            <span>
              <span className="block text-base font-medium">Blur faces</span>
              <span className="block text-sm text-muted">On the photos and in the download</span>
            </span>
            <span className="relative inline-flex shrink-0">
              <input type="checkbox" checked={story.blurFaces} onChange={(e) => edit({ blurFaces: e.target.checked })} className="peer sr-only" />
              <span className="h-6 w-10 rounded-full bg-raised transition-colors duration-[120ms] ease-quiet peer-checked:bg-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)]" aria-hidden />
              <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-card shadow-md transition-transform duration-[220ms] ease-quiet peer-checked:translate-x-4" aria-hidden />
            </span>
          </label>

          <Field id="story-quote" label={`${first}'s words`} optional={story.template !== "quote"} hint="Copy them from a check-in or a message. Keep it short.">
            <textarea id="story-quote" aria-describedby="story-quote-hint" rows={3} maxLength={240} value={story.quote} onChange={(e) => edit({ quote: e.target.value })} className={`${inputClass} py-2`} />
          </Field>

          {missing.length ? (
            <div className="rounded-lg bg-surface px-4 py-3">
              <p className="text-sm font-medium">Left out, because there is no data</p>
              <ul className="mt-1 space-y-0.5 text-sm text-muted">
                {missing.map((m) => (
                  <li key={m.key}>
                    {m.label}: {m.reason.charAt(0).toLowerCase() + m.reason.slice(1)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="min-w-0 space-y-4">
          <StoryPreview model={model} timelineCount={timeline.length} />
          {problems.length ? (
            <ul className="space-y-1 text-sm text-warning" aria-live="polite">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>

      <section aria-labelledby="story-consent-title" className="mt-6 border-t border-line pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 id="story-consent-title" className="text-md font-semibold">
            {first}&apos;s permission
          </h3>
          <ConsentBadge consent={story.consent} on={story.consent === "asked" ? story.askedOn : story.answeredOn} />
        </div>
        <p className="mt-1 text-base text-muted">
          {blocked ?? `${first} agreed${story.answeredOn ? ` on ${dayMonth(story.answeredOn)}` : ""}. You can download this story and show it on your coach page.`}
        </p>
        {story.consent !== "not-asked" ? <p className="mt-1 text-sm text-muted">Changing the photos, the name, face blur or the quote asks {first} again.</p> : null}
        {canRequestConsent(story) ? (
          <p className="mt-1 text-sm text-muted">The request reaches {first}&apos;s Arcwell app once your account is connected to it. For now Arcwell records that you asked.</p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {canRequestConsent(story) ? (
            <Button onClick={() => update(requestConsent(story, todayIso()))}>
              <Icon name="send" size={15} /> Ask {first} to agree
            </Button>
          ) : null}
          <Button variant={canExportStory(story) ? "primary" : "secondary"} disabled={!exportable} onClick={() => download("feed")} aria-describedby="story-export-why">
            Download for feed
          </Button>
          <Button variant="secondary" disabled={!exportable} onClick={() => download("story")} aria-describedby="story-export-why">
            Download for story
          </Button>
          {story.consent === "granted" ? (
            <Button variant="quiet" onClick={() => update(withdrawConsent(story, todayIso()))}>
              {first} withdrew permission
            </Button>
          ) : null}
        </div>
        <p id="story-export-why" className="sr-only">
          {exportable ? "Downloads a PNG image." : (blocked ?? problems[0] ?? "")}
        </p>
        <p className="mt-2 text-sm text-muted" role="status">
          {done ?? (canExportStory(story) ? "Show it on your coach page from Business, Stories." : "")}
        </p>
      </section>
    </Dialog>
  );
}

/** The live preview: the same layout as the download, at feed size. */
function StoryPreview({ model: m, timelineCount }: { model: StoryDrawModel; timelineCount: number }) {
  return (
    <figure className="flex aspect-[4/5] w-full flex-col overflow-hidden rounded-xl border border-line bg-bg shadow-sm" aria-label="Preview of the story">
      <div className="bg-brand px-4 pb-3 pt-4 text-onBrand">
        <p className="text-xs font-semibold opacity-85">Coached by {m.coachName}</p>
        <p className="mt-1 text-xl font-bold leading-tight">{m.name}</p>
        <p className="text-sm opacity-85">{m.goal}</p>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
        {m.template === "before-after" ? (
          <>
            <div className="grid min-h-0 flex-1 grid-cols-2 gap-2">
              <StoryPhotoView photo={m.before} blur={m.blurFaces} caption="Before" />
              <StoryPhotoView photo={m.after} blur={m.blurFaces} caption="After" />
            </div>
            <FigureRow model={m} />
          </>
        ) : null}
        {m.template === "numbers" ? (
          <dl className="grid grid-cols-2 gap-2">
            {m.figures.slice(0, 4).map((f) => (
              <div key={f.key} className="rounded-lg border border-line bg-card px-2.5 py-2">
                <dt className="text-xs text-muted">{f.label}</dt>
                <dd className="tnum font-mono text-lg font-medium">{f.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {m.template === "timeline" ? (
          <ol className="space-y-1.5">
            {m.timeline.slice(0, 7).map((s, i) => (
              <li key={`${s.date}-${s.label}`} className="flex items-baseline gap-2">
                <span className={`h-2 w-2 shrink-0 rounded-full ${i === Math.min(timelineCount, 7) - 1 ? "bg-brand" : "bg-ink"}`} aria-hidden />
                <span className="tnum w-12 shrink-0 font-mono text-xs text-muted">{dayMonth(s.date)}</span>
                <span className="text-sm">{s.label}</span>
              </li>
            ))}
          </ol>
        ) : null}
        {m.template === "quote" ? (
          <>
            <blockquote className="text-md font-semibold leading-snug">
              <span className="text-brandInk">&ldquo;</span>
              {m.quote || <span className="font-normal text-faint">Their words go here</span>}
            </blockquote>
            <p className="text-sm text-muted">— {m.name}</p>
            <div className="mt-auto">
              <FigureRow model={m} />
            </div>
          </>
        ) : null}
        <div className="mt-auto border-t border-line pt-2">
          <VerifiedMark />
        </div>
      </div>
    </figure>
  );
}

function FigureRow({ model }: { model: StoryDrawModel }) {
  if (!model.figures.length) return null;
  return (
    <dl className="grid grid-cols-3 gap-2">
      {model.figures.slice(0, 3).map((f) => (
        <div key={f.key} className="min-w-0">
          <dt className="truncate text-xs text-muted">{f.label}</dt>
          <dd className="tnum truncate font-mono text-base font-medium">{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}
