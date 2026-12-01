// Intake and health form (Phase 17): what the client answers in the Arcwell app when they join,
// and the rules that read those answers. Pure functions only, so each rule can be tested on its
// own. The types of the stored answers live in lib/data.ts with the sample INTAKES.

import type {
  DietType,
  DoctorClearance,
  Food,
  Injury,
  InjuryArea,
  IntakeAnswers,
  IntakeRecord,
  IntakeVersion,
  ParqKey,
  PlanDay,
} from "./data";

/* ------------------------------------------------------------------ the form */

export type IntakeSectionKey = "basics" | "health" | "readiness" | "injuries" | "diet" | "lifestyle" | "training" | "goal";

export type IntakeSection = {
  key: IntakeSectionKey;
  title: string;
  /** Optional sections can be switched off by the coach. Safety sections never can. */
  optional: boolean;
  /** One line under the title in the preview. */
  about: string;
  questions: string[];
};

/** PAR-Q style readiness questions: any "yes" asks for a doctor's clearance. */
export const PARQ: { key: ParqKey; question: string; short: string }[] = [
  { key: "heart", question: "Has a doctor ever said you have a heart condition and should only do activity a doctor recommends?", short: "heart condition, activity limited by a doctor" },
  { key: "chestActive", question: "Do you feel pain in your chest when you are physically active?", short: "chest pain when active" },
  { key: "chestRest", question: "In the past month, have you had chest pain when you were not active?", short: "chest pain at rest" },
  { key: "dizzy", question: "Do you lose your balance because of dizziness, or have you ever fainted?", short: "dizziness or fainting" },
  { key: "boneJoint", question: "Do you have a bone or joint problem that more activity could make worse?", short: "bone or joint problem" },
  { key: "bpMedicine", question: "Is a doctor prescribing medicine for your blood pressure or heart?", short: "blood pressure or heart medicine" },
  { key: "doctorSaidNo", question: "Has a doctor told you not to exercise, or do you know any other reason you shouldn't?", short: "told not to exercise" },
];

export const INTAKE_SECTIONS: IntakeSection[] = [
  { key: "basics", title: "Basics", optional: false, about: "Who they are", questions: ["Date of birth", "Height", "Weight", "Sex", "Occupation", "City"] },
  { key: "health", title: "Health", optional: false, about: "Conditions, medicine, pregnancy", questions: ["Conditions: diabetes, thyroid, PCOS, blood pressure, heart, other", "Medicine they take", "Pregnant or had a baby in the last year", "Surgeries"] },
  { key: "readiness", title: "Readiness", optional: false, about: "Seven yes/no questions before exercise", questions: PARQ.map((q) => q.question) },
  { key: "injuries", title: "Injuries", optional: false, about: "Where it hurts and how much", questions: ["Body area", "When it happened", "Pain right now, 0 to 10"] },
  { key: "diet", title: "Diet", optional: true, about: "What they eat and avoid", questions: ["Veg, egg, non-veg, Jain or vegan", "Allergies", "Foods they don't eat", "Meals a day", "Fasting days"] },
  { key: "lifestyle", title: "Lifestyle", optional: true, about: "Sleep, steps, work, stress", questions: ["Sleep hours", "Steps a day", "Work shift", "Stress, 1 to 5", "Alcohol", "Smoking"] },
  { key: "training", title: "Training", optional: true, about: "Experience and equipment", questions: ["Training experience", "Home or gym, and what equipment", "Days a week they can train", "Session length"] },
  { key: "goal", title: "Goal", optional: true, about: "What they want and why now", questions: ["Goal", "Target", "By when", "Why now?"] },
];

export const MAX_CUSTOM_QUESTIONS = 5;
const MAX_QUESTION_LENGTH = 140;

/** The first problem with the coach's custom questions, or null when they are fine. */
export function customQuestionError(questions: string[]): string | null {
  if (questions.length > MAX_CUSTOM_QUESTIONS) return `Up to ${MAX_CUSTOM_QUESTIONS} questions of your own.`;
  if (questions.some((q) => !q.trim())) return "A question is empty. Type it or remove it.";
  if (questions.some((q) => q.trim().length > MAX_QUESTION_LENGTH)) return `Keep each question under ${MAX_QUESTION_LENGTH} characters.`;
  const seen = new Set<string>();
  for (const q of questions) {
    const k = q.trim().toLowerCase();
    if (seen.has(k)) return "Two questions are the same.";
    seen.add(k);
  }
  return null;
}

export const customQuestionsValid = (questions: string[]): boolean => customQuestionError(questions) === null;

/** The sections the client will see, given the optional ones the coach switched off. */
export const shownSections = (off: IntakeSectionKey[]): IntakeSection[] =>
  INTAKE_SECTIONS.filter((s) => !s.optional || !off.includes(s.key));

/* ------------------------------------------------------------------ labels */

export const DIET_LABEL: Record<DietType, string> = {
  veg: "Vegetarian",
  egg: "Eggetarian",
  "non-veg": "Non-vegetarian",
  jain: "Jain",
  vegan: "Vegan",
};

const CONDITION_LABEL: Record<IntakeAnswers["health"]["conditions"][number], string> = {
  diabetes: "Diabetes",
  thyroid: "Thyroid",
  pcos: "PCOS",
  bp: "Blood pressure",
  heart: "Heart condition",
};

const AREA_LABEL: Record<InjuryArea, string> = {
  neck: "Neck",
  shoulder: "Shoulder",
  elbow: "Elbow",
  wrist: "Wrist",
  "upper back": "Upper back",
  "lower back": "Lower back",
  hip: "Hip",
  knee: "Knee",
  ankle: "Ankle",
};

export const injuryLabel = (i: Injury) => `${i.side && i.side !== "both" ? `${i.side} ` : ""}${i.area}`.replace(/^./, (c) => c.toUpperCase());

/** "12 Sep" from yyyy-mm-dd, read as a local calendar date. */
export function dayMonth(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** "Answers from 12 Sep" for the first version, "Updated 3 Dec" for every later one. */
export const versionLabel = (versions: IntakeVersion[], index: number): string => {
  const v = versions[index];
  if (!v) return "";
  return index === 0 ? `Answers from ${dayMonth(v.submittedOn)}` : `Updated ${dayMonth(v.submittedOn)}`;
};

/* ------------------------------------------------------------------ red flags */

export type RedFlagSeverity = "stop" | "check";

export type RedFlag = {
  key: string;
  label: string;
  detail: string;
  /** stop: a doctor must clear them first; check: ask and adjust before planning. Both gate AI drafting. */
  severity: RedFlagSeverity;
};

/** Pain at or above this, on the client's 0–10 scale, is a red flag (spec 2.2). */
export const PAIN_FLAG_AT = 6;

/**
 * Medicine that changes how training should be run: beta blockers (heart rate stays low, so
 * RPE replaces heart-rate zones), insulin and sulfonylureas (low sugar during sessions) and
 * blood thinners (bruising and bleeding on falls or heavy contact). Generic and common Indian
 * brand names, matched as whole words.
 */
const TRAINING_MEDICINE: { group: string; words: string[] }[] = [
  { group: "beta blocker", words: ["beta blocker", "beta-blocker", "metoprolol", "atenolol", "propranolol", "bisoprolol", "carvedilol", "nebivolol", "nebicard", "metolar", "aten"] },
  { group: "insulin", words: ["insulin", "lantus", "mixtard", "novorapid", "humalog", "basalog", "tresiba"] },
  { group: "sugar-lowering tablet", words: ["glimepiride", "gliclazide", "glibenclamide", "amaryl"] },
  { group: "blood thinner", words: ["blood thinner", "warfarin", "acitrom", "acenocoumarol", "apixaban", "eliquis", "rivaroxaban", "xarelto", "dabigatran", "clopidogrel", "clopilet", "ecosprin"] },
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The kinds of training-relevant medicine named in a free-text answer. */
export function trainingMedicine(text: string): string[] {
  const t = text.toLowerCase();
  return TRAINING_MEDICINE.filter((g) => g.words.some((w) => new RegExp(`\\b${escape(w)}\\b`).test(t))).map((g) => g.group);
}

/** Every answer that needs the coach's attention before planning, most serious first. */
export function intakeRedFlags(a: IntakeAnswers): RedFlag[] {
  const flags: RedFlag[] = [];
  for (const q of PARQ) {
    if (a.readiness[q.key]) flags.push({ key: `parq-${q.key}`, label: `Said yes: ${q.short}`, detail: q.question, severity: "stop" });
  }
  if (a.health.conditions.includes("heart")) {
    flags.push({ key: "heart", label: "Heart condition", detail: "Listed under health conditions", severity: "stop" });
  }
  if (a.health.pregnancy === "pregnant") {
    flags.push({ key: "pregnancy", label: "Pregnant", detail: "Training needs her doctor's go-ahead and changes by trimester", severity: "stop" });
  } else if (a.health.pregnancy === "postpartum") {
    const m = a.health.postpartumMonths;
    flags.push({ key: "pregnancy", label: "Postpartum", detail: m === undefined ? "Had a baby in the last year" : `Had a baby ${m} ${m === 1 ? "month" : "months"} ago`, severity: "stop" });
  }
  a.injuries.forEach((i, n) => {
    if (i.pain >= PAIN_FLAG_AT) {
      flags.push({ key: `pain-${n}`, label: `${injuryLabel(i)} pain ${i.pain}/10`, detail: `${i.when}${i.note ? ` · ${i.note}` : ""}`, severity: "check" });
    }
  });
  const meds = trainingMedicine(a.health.medication);
  if (meds.length) {
    flags.push({ key: "medicine", label: `Takes a ${meds.join(" and a ")}`, detail: a.health.medication, severity: "check" });
  }
  return flags;
}

/**
 * AI drafting is allowed when there is nothing to clear, or when a doctor's clearance was
 * recorded on or after the answers it covers. New answers after the clearance need a new one.
 */
export function isClearedForAI(flags: RedFlag[], clearance: DoctorClearance | null, answersFrom?: string): boolean {
  if (flags.length === 0) return true;
  if (!clearance) return false;
  return answersFrom === undefined || clearance.date >= answersFrom;
}

/** What is wrong with a clearance the coach is recording, field by field. */
export function validateClearance(c: { date: string; note: string }, today: string): { date?: string; note?: string } {
  const e: { date?: string; note?: string } = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.date)) e.date = "Pick the date the doctor cleared them.";
  else if (c.date > today) e.date = "The date can't be in the future.";
  if (c.note.trim().length < 3) e.note = "Write who cleared them and anything they said to watch.";
  return e;
}

/* ------------------------------------------------------------------ versions */

export const latestVersion = (r: IntakeRecord | null | undefined): IntakeVersion | null => (r && r.versions.length ? (r.versions[r.versions.length - 1] ?? null) : null);

/** Asking for an update keeps every earlier version as history; the client's new answers are added, never written over. */
export function requestUpdate(r: IntakeRecord, today: string): IntakeRecord {
  return { ...r, versions: r.versions.slice(), updateRequestedOn: today };
}

/** A new set of answers from the app: added as the newest version, and the request is done. */
export function addVersion(r: IntakeRecord, v: IntakeVersion): IntakeRecord {
  return { ...r, versions: [...r.versions, v], updateRequestedOn: null };
}

export type IntakeRow = { label: string; value: string };
export type IntakeGroup = { key: IntakeSectionKey | "custom"; title: string; rows: IntakeRow[] };

const list = (xs: string[], none = "None") => (xs.length ? xs.join(", ") : none);
const yesNo = (b: boolean) => (b ? "Yes" : "No");

/** Every answer as label and value, grouped by section, in the order the client saw them. */
export function intakeGroups(a: IntakeAnswers): IntakeGroup[] {
  const g: IntakeGroup[] = [];
  const b = a.basics;
  g.push({ key: "basics", title: "Basics", rows: [
    { label: "Date of birth", value: b.dob ? new Date(`${b.dob}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—" },
    { label: "Height", value: b.heightCm ? `${b.heightCm} cm` : "—" },
    { label: "Weight", value: b.weightKg ? `${b.weightKg} kg` : "—" },
    { label: "Sex", value: b.sex.replace(/^./, (c) => c.toUpperCase()) },
    { label: "Occupation", value: b.occupation || "—" },
    { label: "City", value: b.city || "—" },
  ] });
  const h = a.health;
  g.push({ key: "health", title: "Health", rows: [
    { label: "Conditions", value: list([...h.conditions.map((c) => CONDITION_LABEL[c]), ...(h.otherCondition ? [h.otherCondition] : [])]) },
    { label: "Medicine", value: h.medication || "None" },
    { label: "Pregnancy", value: h.pregnancy === "no" ? "No" : h.pregnancy === "pregnant" ? "Pregnant" : `Postpartum${h.postpartumMonths !== undefined ? `, ${h.postpartumMonths} months` : ""}` },
    { label: "Surgeries", value: h.surgeries || "None" },
  ] });
  g.push({ key: "readiness", title: "Readiness", rows: PARQ.map((q) => ({ label: q.question, value: yesNo(a.readiness[q.key]) })) });
  g.push({ key: "injuries", title: "Injuries", rows: a.injuries.length
    ? a.injuries.map((i) => ({ label: AREA_LABEL[i.area] + (i.side && i.side !== "both" ? ` (${i.side})` : ""), value: `Pain ${i.pain}/10 · ${i.when}${i.note ? ` · ${i.note}` : ""}` }))
    : [{ label: "Injuries", value: "None" }] });
  if (a.diet) {
    const d = a.diet;
    g.push({ key: "diet", title: "Diet", rows: [
      { label: "Diet", value: DIET_LABEL[d.type] },
      { label: "Allergies", value: list(d.allergies) },
      { label: "Doesn't eat", value: list(d.dislikes) },
      { label: "Meals a day", value: String(d.mealsPerDay) },
      { label: "Fasting days", value: list(d.fastingDays) },
    ] });
  }
  if (a.lifestyle) {
    const l = a.lifestyle;
    g.push({ key: "lifestyle", title: "Lifestyle", rows: [
      { label: "Sleep", value: `${l.sleepHours} h a night` },
      { label: "Steps", value: `${l.steps.toLocaleString("en-IN")} a day` },
      { label: "Work shift", value: l.shift.replace(/^./, (c) => c.toUpperCase()) },
      { label: "Stress", value: `${l.stress} of 5` },
      { label: "Alcohol", value: l.alcohol.replace(/^./, (c) => c.toUpperCase()) },
      { label: "Smoking", value: yesNo(l.smoking) },
    ] });
  }
  if (a.training) {
    const t = a.training;
    g.push({ key: "training", title: "Training", rows: [
      { label: "Experience", value: t.experience },
      { label: "Where", value: t.where === "gym" ? "Gym" : `Home${t.homeKit.length ? `: ${t.homeKit.join(", ")}` : ", no equipment"}` },
      { label: "Days a week", value: String(t.daysPerWeek) },
      { label: "Session length", value: `${t.sessionMinutes} min` },
    ] });
  }
  if (a.goal) {
    g.push({ key: "goal", title: "Goal", rows: [
      { label: "Goal", value: a.goal.goal },
      { label: "Target", value: a.goal.target || "—" },
      { label: "By when", value: a.goal.deadline || "—" },
      { label: "Why now?", value: a.goal.whyNow || "—" },
    ] });
  }
  if (a.custom?.length) {
    g.push({ key: "custom", title: "Your questions", rows: a.custom.map((c) => ({ label: c.question, value: c.answer || "—" })) });
  }
  return g;
}

export type IntakeChange = { section: string; label: string; before: string; after: string };

/** What changed between two versions, answer by answer. Used to compare after an update. */
export function intakeChanges(older: IntakeAnswers, newer: IntakeAnswers): IntakeChange[] {
  const flat = (a: IntakeAnswers) => new Map(intakeGroups(a).flatMap((g) => g.rows.map((r) => [`${g.title}\u0000${r.label}`, r.value] as const)));
  const was = flat(older);
  const now = flat(newer);
  const keys = [...new Set([...was.keys(), ...now.keys()])];
  return keys
    .filter((k) => was.get(k) !== now.get(k))
    .map((k) => {
      const [section, label] = k.split("\u0000") as [string, string];
      return { section, label, before: was.get(k) ?? "—", after: now.get(k) ?? "—" };
    });
}

/* ------------------------------------------------------------------ summary */

/**
 * The short version for headers: diet type, allergies, injuries with pain, equipment and days.
 * `parts` joined with " · " reads like "Jain · no peanuts · knee pain 7/10 · home, dumbbells · 4 days".
 */
export function intakeSummary(a: IntakeAnswers): { diet: string | null; allergies: string[]; injuries: string[]; equipment: string | null; days: string | null; parts: string[]; line: string } {
  const diet = a.diet ? DIET_LABEL[a.diet.type] : null;
  const allergies = a.diet?.allergies ?? [];
  const injuries = a.injuries.filter((i) => i.pain > 0).map((i) => `${injuryLabel(i).toLowerCase()} pain ${i.pain}/10`);
  const equipment = a.training ? (a.training.where === "gym" ? "gym" : `home${a.training.homeKit.length ? `, ${a.training.homeKit.join(", ").toLowerCase()}` : ", no equipment"}`) : null;
  const days = a.training ? `${a.training.daysPerWeek} ${a.training.daysPerWeek === 1 ? "day" : "days"}` : null;
  const parts = [diet, ...allergies.map((x) => `no ${x.toLowerCase()}`), ...injuries, equipment, days].filter((p): p is string => !!p);
  return { diet, allergies, injuries, equipment, days, parts, line: parts.join(" · ") };
}

/** For the top of a printed diet plan: "Diet: Jain · Allergies: peanuts". Null without diet answers. */
export function intakeDietLine(a: IntakeAnswers | null): string | null {
  if (!a?.diet) return null;
  return `Diet: ${DIET_LABEL[a.diet.type]} · Allergies: ${a.diet.allergies.length ? a.diet.allergies.join(", ").toLowerCase() : "none listed"}`;
}

/** What a builder header needs, worked out on the server so the client gets a few strings. */
export type BuilderIntake = {
  line: string;
  flagWord: string | null;
  cleared: boolean;
  diet: { type: DietType; allergies: string[] } | null;
  /** Injuries that hurt now, for the workout builder's warning. */
  injuries: Injury[];
};

export function builderIntake(r: IntakeRecord | null | undefined): BuilderIntake | null {
  const v = latestVersion(r);
  if (!r || !v) return null;
  const flags = intakeRedFlags(v.answers);
  return {
    line: intakeSummary(v.answers).line,
    flagWord: flags.length === 0 ? null : flags.length === 1 ? "1 red flag" : `${flags.length} red flags`,
    cleared: isClearedForAI(flags, r.clearance, v.submittedOn),
    diet: v.answers.diet ? { type: v.answers.diet.type, allergies: v.answers.diet.allergies } : null,
    injuries: currentInjuries(v.answers),
  };
}

/* ------------------------------------------------------------------ diet rules */

const MEAT = ["chicken", "mutton", "fish", "prawn", "meen", "murgh", "keema", "machher"];
const EGG = ["egg", "anda"];
/** Jain food leaves out roots and bulbs. Matched on names, so dishes are only caught when named. */
const ROOTS = ["potato", "aloo", "onion", "pyaz", "garlic", "lehsun", "carrot", "beetroot", "radish", "mooli", "samosa"];
const ANIMAL = ["milk", "curd", "dahi", "paneer", "ghee", "butter", "whey", "chai", "cheese", "lassi"];
const ALLERGY_WORDS: Record<string, string[]> = {
  dairy: ANIMAL,
  lactose: ANIMAL,
  milk: ANIMAL,
  gluten: ["wheat", "roti", "chapati", "rava", "upma", "samosa", "oats"],
  wheat: ["wheat", "roti", "chapati", "rava", "upma", "samosa"],
  egg: EGG,
  eggs: EGG,
  peanut: ["peanut", "groundnut", "moongphali", "kadalai", "shenga"],
  peanuts: ["peanut", "groundnut", "moongphali", "kadalai", "shenga"],
  fish: ["fish", "meen", "machher"],
  shellfish: ["prawn", "shrimp", "crab"],
};

type FoodLike = Pick<Food, "name" | "aka" | "category">;
const words = (f: FoodLike) => [f.name, ...f.aka].join(" ").toLowerCase();
const hasAny = (text: string, ws: string[]) => ws.some((w) => text.includes(w));

/** Why this food doesn't fit the client's diet type or allergies, or null when it does. */
export function foodConflict(f: FoodLike, diet: { type: DietType; allergies: string[] } | null): string | null {
  if (!diet) return null;
  const t = words(f);
  const meat = f.category === "Eggs, meat and fish" && !hasAny(t, EGG) ? true : hasAny(t, MEAT);
  const egg = hasAny(t, EGG);
  const dairy = f.category === "Dairy" || hasAny(t, ANIMAL);
  const label = DIET_LABEL[diet.type].toLowerCase();
  if (diet.type !== "non-veg" && meat) return `${f.name} is not ${label}`;
  if ((diet.type === "veg" || diet.type === "jain" || diet.type === "vegan") && egg) return `${f.name} has egg; the client is ${label}`;
  if (diet.type === "vegan" && dairy) return `${f.name} has dairy; the client is vegan`;
  if (diet.type === "jain" && hasAny(t, ROOTS)) return `${f.name} has root vegetables; the client eats Jain`;
  for (const a of diet.allergies) {
    const key = a.trim().toLowerCase();
    const ws = ALLERGY_WORDS[key] ?? [key.replace(/s$/, "")];
    if (hasAny(t, ws)) return `${f.name}: the client is allergic to ${a.toLowerCase()}`;
  }
  return null;
}

/* ------------------------------------------------------------------ training rules */

/**
 * Which library exercises load an injured area: by the muscle the library records, and by the
 * movement in the name (a lunge loads the knee whatever the muscle column says).
 */
const AREA_LOAD: Record<InjuryArea, { muscles: string[]; names: string[] }> = {
  knee: { muscles: ["Quadriceps"], names: ["squat", "lunge", "leg press", "step-up", "jump"] },
  hip: { muscles: ["Glutes"], names: ["hip thrust", "lunge", "split squat", "deadlift", "squat"] },
  "lower back": { muscles: ["Hamstrings"], names: ["deadlift", "back squat", "good morning", "swing", "row"] },
  "upper back": { muscles: ["Upper back", "Traps"], names: ["row", "shrug", "pull-up", "pulldown"] },
  shoulder: { muscles: ["Shoulders", "Chest"], names: ["press", "pull-up", "raise", "push-up", "dip"] },
  neck: { muscles: ["Traps"], names: ["shrug", "overhead press", "back squat"] },
  elbow: { muscles: ["Grip"], names: ["curl", "press", "push-up", "pull-up", "pulldown", "dip", "extension"] },
  wrist: { muscles: ["Grip"], names: ["push-up", "press", "plank", "carry", "curl"] },
  ankle: { muscles: [], names: ["lunge", "split squat", "jump", "carry", "skipping", "calf"] },
};

/** Injuries that hurt now (pain above zero), which a plan must work around. */
export const currentInjuries = (a: IntakeAnswers | null): Injury[] => (a ? a.injuries.filter((i) => i.pain > 0) : []);

/** The current injury this exercise loads, if any. */
export function loadsInjury(exercise: string, library: { name: string; muscle: string }[], injuries: Injury[]): Injury | null {
  const muscle = library.find((l) => l.name === exercise)?.muscle;
  const n = exercise.toLowerCase();
  return injuries.find((i) => {
    const rule = AREA_LOAD[i.area];
    return (muscle !== undefined && rule.muscles.includes(muscle)) || rule.names.some((w) => n.includes(w));
  }) ?? null;
}

/** The exercises in a week that load a current injury: for the builder header's warning. */
export function injuryClashes(days: PlanDay[], library: { name: string; muscle: string }[], inj: Injury[]): { exercise: string; injury: Injury }[] {
  if (!inj.length) return [];
  const seen = new Set<string>();
  const out: { exercise: string; injury: Injury }[] = [];
  for (const d of days) {
    for (const e of d.exercises) {
      const hit = loadsInjury(e.name, library, inj);
      if (hit && !seen.has(e.name)) {
        seen.add(e.name);
        out.push({ exercise: e.name, injury: hit });
      }
    }
  }
  return out;
}

/* ------------------------------------------------------------------ clearance in this browser */

/** Until the backend stores it, a clearance recorded on the profile is kept for this browser session. */
export const CLEARANCE_KEY = (clientId: string) => `arcwell.intake-clearance.${clientId}`;

/** A stored clearance, or null when the stored text is missing or not a clearance. */
export function parseClearance(raw: string | null): DoctorClearance | null {
  if (!raw) return null;
  try {
    const x = JSON.parse(raw) as Record<string, unknown> | null;
    return x && typeof x.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && typeof x.note === "string" ? { date: x.date, note: x.note } : null;
  } catch {
    return null;
  }
}

/** The builder's warning line, or null: "Back squat, Leg press load the left knee (pain 7/10)". */
export function clashWarning(clashes: { exercise: string; injury: Injury }[]): string | null {
  if (!clashes.length) return null;
  const byInjury = new Map<string, { names: string[]; injury: Injury }>();
  for (const c of clashes) {
    const k = injuryLabel(c.injury);
    const e = byInjury.get(k) ?? { names: [], injury: c.injury };
    e.names.push(c.exercise);
    byInjury.set(k, e);
  }
  return [...byInjury.entries()]
    .map(([k, e]) => `${e.names.join(", ")} ${e.names.length === 1 ? "loads" : "load"} the ${k.toLowerCase()} (pain ${e.injury.pain}/10)`)
    .join("; ");
}
