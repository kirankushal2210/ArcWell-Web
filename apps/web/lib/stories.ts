// Transformation stories: pure logic only (no React). Every figure on a story is read from the
// client's logs; anything without data is left out with the reason, never estimated.

import type { Client, Measurement, PhotoSet, Story, StoryConsent, StoryPhoto, StoryPrivacy, StoryTemplate } from "./data";
import { measurementChange, signed, weighInDates, weightChange } from "./domain";

export type { Story, StoryConsent, StoryPhoto, StoryPrivacy, StoryTemplate } from "./data";

export const TEMPLATES: { key: StoryTemplate; label: string; hint: string }[] = [
  { key: "before-after", label: "Before and after", hint: "Two photos side by side" },
  { key: "numbers", label: "Numbers", hint: "The results in big figures" },
  { key: "timeline", label: "Journey", hint: "Dated steps from day one" },
  { key: "quote", label: "Quote", hint: "Their words, with the figures" },
];

export const TEMPLATE_LABEL: Record<StoryTemplate, string> = Object.fromEntries(TEMPLATES.map((t) => [t.key, t.label])) as Record<StoryTemplate, string>;

export const CONSENT_LABEL: Record<StoryConsent, string> = {
  "not-asked": "Not asked yet",
  asked: "Waiting for answer",
  granted: "Agreed",
  declined: "Said no",
};

export const PRIVACY_LABEL: Record<StoryPrivacy, string> = {
  "first-name": "First name",
  initials: "Initials",
  anonymous: "No name",
};

/** The verified mark printed on every card. */
export const VERIFIED_MARK = "Figures from Arcwell logs";

/* ------------------------------------------------------------------ figures */

export type FigureKey = "weight" | "weeks" | "adherence" | "waist";
export type Figure = { key: FigureKey; label: string; value: string; detail: string };
export type MissingFigure = { key: FigureKey; label: string; reason: string };

const DAY = 86400000;
const toDate = (iso: string) => new Date(`${iso}T00:00:00`);
const weeksSince = (iso: string, today: Date) => Math.floor((today.getTime() - toDate(iso).getTime()) / (7 * DAY));

/** "12 Nov": the short date used in consent messages. */
export const dayMonth = (iso: string) => toDate(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/**
 * The figures a story can show, each backed by logged data, plus the ones left out and why.
 * Weight change uses the first and latest weigh-in; waist uses the first and latest measurement.
 */
export function storyFigures(client: Client, measurements: Measurement[], today: Date = new Date()): { figures: Figure[]; missing: MissingFigure[] } {
  const figures: Figure[] = [];
  const missing: MissingFigure[] = [];

  const w = client.weights;
  if (w.length >= 2) {
    const first = w[0] as number;
    const last = w[w.length - 1] as number;
    figures.push({ key: "weight", label: "Weight change", value: signed(weightChange(w), " kg"), detail: `${first} kg to ${last} kg over ${w.length} weigh-ins` });
  } else {
    missing.push({ key: "weight", label: "Weight change", reason: w.length === 1 ? "Only one weigh-in logged, so there is no change to show" : "No weigh-ins logged yet" });
  }

  const weeks = weeksSince(client.joined, today);
  if (weeks >= 1) figures.push({ key: "weeks", label: "Weeks coached", value: String(weeks), detail: `since joining on ${dayMonth(client.joined)}` });
  else missing.push({ key: "weeks", label: "Weeks coached", reason: "Joined less than a week ago" });

  if (client.adherence !== null) figures.push({ key: "adherence", label: "Followed plan", value: `${client.adherence}%`, detail: "of planned workouts, last 4 weeks" });
  else missing.push({ key: "adherence", label: "Followed plan", reason: "No plan yet, so there is nothing to measure" });

  const waist = measurements.find((m) => m.label === "Waist");
  const waistChange = waist ? measurementChange(waist) : null;
  if (waist && waistChange !== null) {
    figures.push({ key: "waist", label: "Waist change", value: signed(waistChange, ` ${waist.unit}`), detail: `over ${waist.entries.length} measurements` });
  } else {
    missing.push({ key: "waist", label: "Waist change", reason: waist ? "Only one waist measurement logged" : "No waist measurements logged" });
  }

  return { figures, missing };
}

/** Dated steps for the journey template, from the client's own records only. */
export function storyTimeline(client: Client, measurements: Measurement[], today: Date = new Date()): { date: string; label: string }[] {
  const out: { date: string; label: string }[] = [{ date: client.joined, label: "Joined" }];
  const dates = weighInDates(client, today);
  const firstW = client.weights[0];
  const lastW = client.weights[client.weights.length - 1];
  if (firstW !== undefined && dates[0]) out.push({ date: dates[0], label: `First weigh-in: ${firstW} kg` });
  if (client.journey.started.transformation) out.push({ date: client.journey.started.transformation, label: "Transformation started" });
  if (client.journey.started.maintenance) out.push({ date: client.journey.started.maintenance, label: "Maintenance started" });
  const waist = measurements.find((m) => m.label === "Waist");
  const lastWaist = waist?.entries[waist.entries.length - 1];
  if (waist && lastWaist && waist.entries.length >= 2) out.push({ date: lastWaist.date, label: `Waist ${lastWaist.value} ${waist.unit}` });
  if (lastW !== undefined && client.weights.length >= 2 && dates[dates.length - 1]) out.push({ date: dates[dates.length - 1] as string, label: `Latest weigh-in: ${lastW} kg` });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/* ------------------------------------------------------------------- names */

/** The client's name as the card shows it. */
export function displayName(name: string, privacy: StoryPrivacy): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (privacy === "first-name") return parts[0] ?? "A client";
  if (privacy === "initials") return parts.length ? parts.slice(0, 2).map((p) => `${p[0]?.toUpperCase()}.`).join("") : "A client";
  return "A client";
}

/* ------------------------------------------------------------------ photos */

export const photoKey = (p: StoryPhoto) => `${p.date}|${p.angle}`;

/** Every photo the client has logged, oldest first. */
export const photoChoices = (sets: PhotoSet[]): StoryPhoto[] =>
  [...sets].sort((a, b) => a.date.localeCompare(b.date)).flatMap((s) => s.angles.map((angle) => ({ date: s.date, angle })));

/** Default pick: front photo from the first and from the latest set. */
export function defaultPhotos(sets: PhotoSet[]): { before: StoryPhoto | null; after: StoryPhoto | null } {
  const sorted = [...sets].sort((a, b) => a.date.localeCompare(b.date));
  const a = sorted[0];
  const b = sorted[sorted.length - 1];
  const angle = (s: PhotoSet) => (s.angles.includes("Front") ? "Front" : (s.angles[0] ?? "Front"));
  return { before: a ? { date: a.date, angle: angle(a) } : null, after: b && b !== a ? { date: b.date, angle: angle(b) } : null };
}

/**
 * What stops the chosen template from making a complete card, in plain words. An empty list
 * means the card is ready (consent is checked separately).
 */
export function templateProblems(story: Story, figures: Figure[], photoSets: PhotoSet[], firstName: string): string[] {
  const out: string[] = [];
  if (story.template === "before-after") {
    const days = new Set(photoSets.map((s) => s.date)).size;
    if (days < 2) out.push(days === 0 ? `${firstName} hasn't logged any progress photos yet.` : `${firstName} has photos from one day only. Before and after needs two.`);
    else if (!story.before || !story.after) out.push("Pick a before and an after photo.");
    else if (story.before.date >= story.after.date) out.push("The before photo must be older than the after photo.");
  }
  if ((story.template === "numbers" || story.template === "quote") && figures.length === 0) out.push(`${firstName} has no logged figures to show yet.`);
  if (story.template === "quote" && !story.quote.trim()) out.push(`Type ${firstName}'s words in the quote box.`);
  return out;
}

/* ------------------------------------------------------------------ consent */

/** A story leaves Arcwell (download or coach page) only once the client has agreed. */
export const canExportStory = (story: Pick<Story, "consent">) => story.consent === "granted";

export const canRequestConsent = (story: Pick<Story, "consent">) => story.consent === "not-asked";

/** Stories shown on the public coach page: agreed and switched on. */
export const storiesOnCoachPage = <T extends Pick<Story, "consent" | "onCoachPage">>(stories: T[]): T[] =>
  stories.filter((s) => s.consent === "granted" && s.onCoachPage);

/** Records that the coach asked. The request reaches the client's app once the backend is connected. */
export function requestConsent(story: Story, todayIso: string): Story {
  if (!canRequestConsent(story)) return story;
  return { ...story, consent: "asked", askedOn: todayIso, answeredOn: undefined };
}

/** The client withdrew: the story leaves the coach page at once and becomes a private draft. */
export function withdrawConsent(story: Story, todayIso: string): Story {
  return { ...story, consent: "declined", answeredOn: todayIso, onCoachPage: false };
}

/** Consent covers the photos, the name shown, face blur and the quote. */
const COVERED = ["before", "after", "privacy", "blurFaces", "quote"] as const;

/** True when the patch changes something the client agreed to (or was asked about). */
export function changesConsentedParts(story: Story, patch: Partial<Story>): boolean {
  return COVERED.some((k) => k in patch && JSON.stringify(patch[k] ?? null) !== JSON.stringify(story[k] ?? null));
}

/**
 * Applies an edit. Changing a consented part sends the story back to "not asked" (the client is
 * asked again) and takes it off the coach page.
 */
export function editStory(story: Story, patch: Partial<Omit<Story, "id" | "clientId" | "consent" | "askedOn" | "answeredOn" | "onCoachPage">>): Story {
  const next = { ...story, ...patch };
  if (story.consent !== "not-asked" && changesConsentedParts(story, patch)) {
    return { ...next, consent: "not-asked", askedOn: undefined, answeredOn: undefined, onCoachPage: false };
  }
  return next;
}

/** Shows or hides a story on the coach page; only an agreed story can be shown. */
export const setOnCoachPage = (story: Story, on: boolean): Story => (on && !canExportStory(story) ? story : { ...story, onCoachPage: on });

/** Why the download is blocked, in one plain sentence; null when it is allowed. */
export function consentBlockReason(story: Story, firstName: string): string | null {
  switch (story.consent) {
    case "granted":
      return null;
    case "not-asked":
      return `Ask ${firstName} to agree before you download or share this story.`;
    case "asked":
      return `Waiting for ${firstName} to agree in the Arcwell app${story.askedOn ? ` — asked ${dayMonth(story.askedOn)}` : ""}.`;
    case "declined":
      return `${firstName} said no${story.answeredOn ? ` on ${dayMonth(story.answeredOn)}` : ""}. The story stays a private draft.`;
  }
}

/** A new draft for a client: photos picked when there are two days of them, else the numbers card. */
export function newStory(clientId: string, photoSets: PhotoSet[], id: string, todayIso: string): Story {
  const photos = defaultPhotos(photoSets);
  return {
    id,
    clientId,
    template: photos.before && photos.after ? "before-after" : "numbers",
    ...photos,
    privacy: "first-name",
    blurFaces: true,
    quote: "",
    consent: "not-asked",
    onCoachPage: false,
    createdOn: todayIso,
  };
}

/* ---------------------------------------------------------- coach page cards */

/** What the public page may show for one story: already privacy-applied, nothing else. */
export type StoryCard = {
  id: string;
  name: string;
  goal: string;
  figures: Figure[];
  quote: string | null;
  before: StoryPhoto | null;
  after: StoryPhoto | null;
  blurFaces: boolean;
  onCoachPage: boolean;
};

/**
 * Cards for the agreed stories only, so nothing a client hasn't agreed to reaches the public
 * page. Each keeps its on-page switch so the page can hide it at once when that changes.
 */
export function publicStoryCards(stories: Story[], clients: Client[], measurements: Record<string, Measurement[]>, today: Date = new Date()): StoryCard[] {
  return stories.filter(canExportStory).flatMap((s) => {
    const c = clients.find((x) => x.id === s.clientId);
    if (!c) return [];
    const photos = s.template === "before-after";
    return [
      {
        id: s.id,
        name: displayName(c.name, s.privacy),
        goal: c.goal,
        figures: storyFigures(c, measurements[c.id] ?? [], today).figures,
        quote: s.quote.trim() || null,
        before: photos ? s.before : null,
        after: photos ? s.after : null,
        blurFaces: s.blurFaces,
        onCoachPage: s.onCoachPage,
      },
    ];
  });
}

/**
 * The cards to show now. A story the coach changed in this browser overrides the sample: if it
 * is no longer agreed or no longer switched on, it disappears from the page.
 */
export function visibleCards(cards: StoryCard[], saved: Pick<Story, "id" | "consent" | "onCoachPage">[]): StoryCard[] {
  return cards.filter((c) => {
    const s = saved.find((x) => x.id === c.id);
    return s ? s.consent === "granted" && s.onCoachPage : c.onCoachPage;
  });
}

/* ----------------------------------------------------------------- storage */

/** Until the backend stores stories, edits wait in this browser under this key. */
export const STORIES_KEY = "arcwell.stories";

const TEMPLATE_KEYS: StoryTemplate[] = ["before-after", "numbers", "timeline", "quote"];
const PRIVACY_KEYS: StoryPrivacy[] = ["first-name", "initials", "anonymous"];
const CONSENT_KEYS: StoryConsent[] = ["not-asked", "asked", "granted", "declined"];

const isPhoto = (p: unknown): p is StoryPhoto => !!p && typeof p === "object" && typeof (p as StoryPhoto).date === "string" && typeof (p as StoryPhoto).angle === "string";

/** Saved stories, dropping anything malformed. */
export function parseStories(raw: string | null): Story[] {
  if (!raw) return [];
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter((s): s is Story => {
      if (!s || typeof s !== "object") return false;
      const x = s as Story;
      return (
        typeof x.id === "string" &&
        typeof x.clientId === "string" &&
        TEMPLATE_KEYS.includes(x.template) &&
        PRIVACY_KEYS.includes(x.privacy) &&
        CONSENT_KEYS.includes(x.consent) &&
        typeof x.blurFaces === "boolean" &&
        typeof x.quote === "string" &&
        typeof x.onCoachPage === "boolean" &&
        typeof x.createdOn === "string" &&
        (x.before === null || isPhoto(x.before)) &&
        (x.after === null || isPhoto(x.after))
      );
    });
  } catch {
    return [];
  }
}

/** Sample stories with this browser's saved edits on top; new drafts are added, newest first. */
export function mergeStories(base: Story[], saved: Story[]): Story[] {
  const byId = new Map(saved.map((s) => [s.id, s]));
  const merged = base.map((s) => byId.get(s.id) ?? s);
  const extra = saved.filter((s) => !base.some((b) => b.id === s.id));
  return [...extra.sort((a, b) => b.createdOn.localeCompare(a.createdOn)), ...merged];
}

/** Replaces or adds one story. */
export const upsertStory = (list: Story[], story: Story): Story[] =>
  list.some((s) => s.id === story.id) ? list.map((s) => (s.id === story.id ? story : s)) : [story, ...list];
