// Sample data for the coach workspace. Deterministic so numbers are stable across renders.
// Every screen reads through this module; swapping it for the Supabase data layer later
// must not require changing a single component.

export type ClientStatus = "active" | "paused" | "leaving" | "completed";

export type Client = {
  id: string;
  name: string;
  email: string;
  goal: string;
  status: ClientStatus;
  joined: string;
  checkInDay: string;
  /** Planned workouts completed over the last four weeks, or null with no plan yet. */
  adherence: number | null;
  weights: number[];
  targetKg: number | null;
  nextRenewal: string | null;
  feeInr: number | null;
  unread: number;
  lastCheckIn: string | null;
  reviewed: boolean;
  attention?: string;
  journey: Journey;
};

/**
 * The four stages of a client's time with a coach. A client moves forward only; a stage that
 * has not started yet has a null date.
 */
export type JourneyStage = "onboarding" | "transformation" | "maintenance" | "ongoing";

export type Journey = {
  /** The day each stage began, or null when the client has not reached it. */
  started: Record<JourneyStage, string | null>;
  /** Planned length of the transformation block. */
  transformationWeeks: number;
  /** Planned length of the maintenance block that follows it. */
  maintenanceWeeks: number;
};

export type CheckIn = {
  id: string;
  clientId: string;
  clientName: string;
  week: number;
  submittedAt: string;
  reviewed: boolean;
  photos: number;
  weightKg: number | null;
  answers: { question: string; answer: string }[];
};

export type Message = {
  id: string;
  clientId: string;
  clientName: string;
  from: "coach" | "client";
  at: string;
  text: string;
  unread: boolean;
};

/**
 * One exercise in a plan. RPE is the target effort as a range, low to high, the same as the
 * mobile app's RpeRange ([8, 8] for "RPE 8"). Phase marks a primer before the main work or a
 * finisher after it; unset is the main work.
 */
/** What a set is for. Unset or "working" is a normal working set. AMRAP: as many reps as possible. */
export type SetType = "warmup" | "working" | "top" | "backoff" | "amrap" | "drop" | "myo";

/** One set of an exercise written set by set (Phase 23), e.g. a top set before back-off sets. */
export type PlanSet = { reps: string; load?: string; rpe?: [number, number]; type?: SetType };

export type PlanExercise = {
  name: string;
  sets: number;
  reps: string;
  restSec: number;
  /** e.g. "60 kg", "bodyweight" */
  load?: string;
  rpe?: [number, number];
  phase?: "primer" | "finisher";
  /**
   * Set by set, when the sets differ. Then `sets` is the number of rows and `reps`, `load`, `rpe`
   * follow the first working row, so older screens still read something true.
   */
  setRows?: PlanSet[];
  /** Superset or giant set letter: exercises next to each other with the same letter are done back to back. */
  group?: string;
};

/**
 * A day in the week, in order. A rest day has no exercises and may carry what to do instead
 * (a walk, mobility). The note shows above the session in the client's app.
 */
export type PlanDay = {
  name: string;
  kind?: "rest";
  note?: string;
  exercises: PlanExercise[];
};

export type Plan = {
  clientId: string;
  clientName: string;
  status: "none" | "draft" | "active" | "ending";
  week: number;
  weeks: number;
  /** Week 1 of the phase; every week when the plan has no `block`. */
  days: PlanDay[];
  /**
   * Every week of the phase when the weeks differ (Phase 21), e.g. load going up and a lighter
   * week. Read it with blockOf() and currentWeek() in lib/blocks.ts.
   */
  block?: PlanDay[][];
};

/* ------------------------------------------------------------------ */

const NAMES = [
  "Sanjay Rao", "Priya Nair", "Arjun Mehta", "Kavya Iyer", "Rahul Verma",
  "Meera Joshi", "Vikram Shah", "Ananya Desai", "Karthik Reddy", "Sneha Kulkarni",
  "Aditya Bhat", "Riya Sharma", "Nikhil Menon", "Divya Pillai", "Rohit Gupta",
  "Aisha Khan", "Siddharth Rao", "Tanvi Patel", "Harsha Vardhan", "Neha Singh",
  "Manish Kumar", "Pooja Reddy", "Varun Malhotra", "Lakshmi Narayan", "Aman Sethi",
  "Shreya Ghosh", "Kiran Das", "Madhavi Rane", "Omar Sheikh", "Ritu Bansal",
  "Deepak Chauhan", "Anjali Menon", "Suresh Babu", "Ishita Roy", "Gaurav Jain",
  "Nandini Rao", "Farhan Ali", "Bhavya Shetty", "Rakesh Nayak", "Sonal Kapoor",
] as const;

const GOALS = [
  "Lose 8 kg", "Build muscle", "Get stronger", "HYROX prep", "Fat loss + tone",
  "Run 10 km", "Post-injury return", "Recomposition",
] as const;

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** Small deterministic PRNG so the sample data never changes between builds. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

const r = rng(42);
const pick = <T,>(arr: readonly T[]) => arr[Math.floor(r() * arr.length)];
const between = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));

/** A local calendar date as yyyy-mm-dd. Not toISOString(): that is UTC, a day early before 5:30 am IST. */
function localIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return localIso(d);
}
function isoDaysAhead(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return localIso(d);
}

/**
 * A plausible journey from the join date: a week of onboarding, a 12- or 16-week transformation,
 * an 8-week maintenance block, then ongoing coaching. Clients without a plan are still onboarding.
 */
function sampleJourney(joinedAgo: number, hasPlan: boolean, i: number): Journey {
  const transformationWeeks = i % 3 === 0 ? 16 : 12;
  const maintenanceWeeks = 8;
  const onboardingDays = 7;
  const tAgo = joinedAgo - onboardingDays;
  const mAgo = tAgo - transformationWeeks * 7;
  const oAgo = mAgo - maintenanceWeeks * 7;
  return {
    transformationWeeks,
    maintenanceWeeks,
    started: {
      onboarding: isoDaysAgo(joinedAgo),
      transformation: hasPlan && tAgo >= 0 ? isoDaysAgo(tAgo) : null,
      maintenance: hasPlan && mAgo >= 0 ? isoDaysAgo(mAgo) : null,
      ongoing: hasPlan && oAgo >= 0 ? isoDaysAgo(oAgo) : null,
    },
  };
}

export const CLIENTS: Client[] = NAMES.map((name, i) => {
  const status: ClientStatus =
    i % 17 === 0 ? "paused" : i % 23 === 0 ? "leaving" : i % 29 === 0 ? "completed" : "active";
  const hasPlan = i % 11 !== 0;
  const start = 60 + between(0, 55);
  const weights: number[] = [];
  let w = start;
  for (let k = 0; k < 8; k += 1) {
    w += (r() - 0.55) * 1.4;
    weights.push(Math.round(w * 10) / 10);
  }
  const adherence = hasPlan ? between(35, 100) : null;
  const REASONS = [
    "Skipped more workouts this week",
    "No check-in for 6 days",
    "Check-in to review",
    "Missed two sessions",
    "Weight flat for 3 weeks",
    "Asked about a plan change",
  ];
  const attention =
    adherence !== null && adherence < 60
      ? REASONS[i % 3]
      : i % 13 === 0
        ? REASONS[3]
        : i % 19 === 0
          ? REASONS[4]
          : i % 23 === 0
            ? REASONS[5]
            : undefined;

  // Drawn in the same order as before, so every other sample value stays where it was.
  const goal = pick(GOALS);
  const joinedAgo = between(20, 200);

  return {
    id: `c${String(i + 1).padStart(2, "0")}`,
    name,
    email: `${name.split(" ")[0]?.toLowerCase()}@example.com`,
    goal,
    status,
    joined: isoDaysAgo(joinedAgo),
    journey: sampleJourney(joinedAgo, hasPlan, i),
    checkInDay: pick(DAYS),
    adherence,
    weights,
    targetKg: Math.round((start - between(3, 9)) * 10) / 10,
    nextRenewal: status === "active" ? isoDaysAhead(between(2, 40)) : null,
    feeInr: i % 11 === 0 ? null : between(2, 7) * 500,
    unread: r() > 0.72 ? between(1, 3) : 0,
    lastCheckIn: hasPlan ? isoDaysAgo(between(0, 9)) : null,
    reviewed: r() > 0.5,
    attention,
  };
});

/** Copies of the sample clients have ids like `c07x3`: copy 3 of client c07. */
const COPY_ID = /x\d+$/;

/**
 * The sample clients repeated up to `count` rows, for proving the clients table at scale
 * (open `/coach?scale=500`). Copies keep the source's details and open its profile.
 */
export function clientsAtScale(count: number): Client[] {
  const rows: Client[] = [];
  for (let k = 0; rows.length < count; k += 1) {
    for (const c of CLIENTS) {
      if (rows.length >= count) break;
      rows.push(k === 0 ? c : { ...c, id: `${c.id}x${k}`, name: `${c.name} (copy ${k})` });
    }
  }
  return rows;
}

/** A client by id; a scale-test copy resolves to the client it was copied from. */
export const findClient = (id: string): Client | undefined => CLIENTS.find((c) => c.id === id.replace(COPY_ID, ""));

const QUESTIONS = [
  ["How did training feel this week?", "Strong on the first two sessions, the third felt heavy."],
  ["Sleep average?", "6h 20m — two late nights."],
  ["Steps per day?", "About 7,500 on average."],
  ["Anything hurt?", "Left knee a little sore after squats."],
  ["Did you follow the diet this week?", "Mostly, except Saturday dinner out."],
] as const;

export const CHECK_INS: CheckIn[] = CLIENTS.filter((c) => c.lastCheckIn).map((c, i) => ({
  id: `k${String(i + 1).padStart(2, "0")}`,
  clientId: c.id,
  clientName: c.name,
  week: between(3, 12),
  submittedAt: c.lastCheckIn as string,
  reviewed: c.reviewed,
  photos: between(0, 3),
  weightKg: c.weights[c.weights.length - 1] ?? null,
  answers: QUESTIONS.slice(0, between(3, 5)).map(([question, answer]) => ({ question, answer })),
}));

const CLIENT_LINES = [
  "Sent my check-in — knee felt better this week.",
  "Can we swap Thursday to Friday? Work travel.",
  "Hit 100 kg for 5 today. Felt solid.",
  "Struggling with the evening meals, any ideas?",
  "Missed yesterday, long shift. Back today.",
  "Weight is stuck at 78 for ten days now.",
  "Photos uploaded. Do I look leaner?",
];
const COACH_LINES = [
  "Got it. Keep the squat depth where it is, we'll push next week.",
  "Moved Thursday to Friday. Keep the same order.",
  "Nice work. Add 2.5 kg next session.",
  "Let's simplify dinners: protein plus one carb, no cooking marathon.",
  "No stress. Do the short version today.",
  "Hold calories this week, we'll reassess on Monday.",
  "Definitely leaner through the waist. Keep going.",
];

export const MESSAGES: Message[] = CLIENTS.slice(0, 14).flatMap((c, i) => [
  {
    id: `m${i}-1`,
    clientId: c.id,
    clientName: c.name,
    from: "client" as const,
    at: isoDaysAgo(between(0, 3)),
    text: CLIENT_LINES[i % CLIENT_LINES.length] as string,
    unread: c.unread > 0,
  },
  {
    id: `m${i}-2`,
    clientId: c.id,
    clientName: c.name,
    from: "coach" as const,
    at: isoDaysAgo(between(0, 2)),
    text: COACH_LINES[i % COACH_LINES.length] as string,
    unread: false,
  },
]);

const POOL = [
  { name: "Back squat", sets: 4, reps: "6-8", restSec: 150, load: "60 kg" },
  { name: "Romanian deadlift", sets: 3, reps: "8-10", restSec: 120, load: "50 kg" },
  { name: "Bench press", sets: 4, reps: "6-8", restSec: 150, load: "40 kg" },
  { name: "Weighted pull-up", sets: 3, reps: "5-6", restSec: 120 },
  { name: "Walking lunge", sets: 3, reps: "10/leg", restSec: 90 },
  { name: "Overhead press", sets: 3, reps: "8-10", restSec: 120 },
  { name: "Cable row", sets: 3, reps: "10-12", restSec: 90 },
  { name: "Hanging leg raise", sets: 3, reps: "12-15", restSec: 60 },
];

export const PLANS: Plan[] = CLIENTS.map((c, i) => {
  const status = i % 11 === 0 ? "none" : i % 9 === 0 ? "ending" : "active";
  const days: PlanDay[] = ["Day 1 — Lower", "Day 2 — Upper", "Day 3 — Lower", "Day 4 — Upper"].map(
    (name, d) => ({ name, exercises: POOL.slice(d, d + 4).map((e, k) => (k === 0 ? { ...e, rpe: [7, 8] as [number, number] } : { ...e })) }),
  );
  // Every fifth client from the fourth has a top set with back-off sets, and a superset.
  if (i % 5 === 3) {
    const d0 = days[0] as PlanDay;
    const first = d0.exercises[0] as PlanExercise;
    d0.exercises[0] = {
      ...first,
      sets: 4,
      reps: "3",
      load: "70 kg",
      rpe: [8, 8],
      setRows: [
        { reps: "3", load: "70 kg", rpe: [8, 8], type: "top" },
        { reps: "6", load: "60 kg", rpe: [7, 7], type: "backoff" },
        { reps: "6", load: "60 kg", rpe: [7, 7], type: "backoff" },
        { reps: "6", load: "60 kg", rpe: [7, 7], type: "backoff" },
      ],
    };
    const d1 = days[1] as PlanDay;
    d1.exercises = d1.exercises.map((e, k) => (k === 2 || k === 3 ? { ...e, group: "A" } : e));
  }
  // Some coaches lay out the whole week, rest days included.
  if (i % 3 === 0) days.splice(2, 0, { name: "Rest", kind: "rest", note: "30-minute walk and 10 minutes of mobility", exercises: [] });
  // Every fourth client has a block that builds: the first lift of each day goes up 2.5 kg a
  // week, and week 4 is lighter (one set fewer, RPE 6–7).
  const block =
    i % 4 === 1
      ? Array.from({ length: 8 }, (_, w) =>
          days.map((d) => ({
            ...d,
            exercises: d.exercises.map((e, k) => {
              const kg = Number.parseFloat(e.load ?? "");
              if (k !== 0 || !Number.isFinite(kg)) return { ...e };
              if (w === 3) return { ...e, sets: e.sets - 1, load: `${kg + 2.5 * 2} kg`, rpe: [6, 7] as [number, number] };
              return { ...e, load: `${kg + 2.5 * (w > 3 ? w - 1 : w)} kg` };
            }),
          })),
        )
      : undefined;
  return {
    clientId: c.id,
    clientName: c.name,
    status: status as Plan["status"],
    week: between(1, 8),
    weeks: 8,
    days: block?.[0] ?? days,
    block,
  };
});

/** Starting points offered when a coach builds a first week. Copied, never edited in place. */
export type PlanTemplate = { id: string; name: string; summary: string; days: PlanDay[] };

const ex = (name: string, sets: number, reps: string, restSec: number) => ({ name, sets, reps, restSec });

export const PLAN_TEMPLATES: PlanTemplate[] = [
  {
    id: "full-body-3",
    name: "Full body, 3 days",
    summary: "For beginners and busy clients. Every session trains the whole body.",
    days: [
      { name: "Day 1 — Full body A", exercises: [ex("Back squat", 3, "8-10", 120), ex("Bench press", 3, "8-10", 120), ex("Cable row", 3, "10-12", 90)] },
      { name: "Day 2 — Full body B", exercises: [ex("Romanian deadlift", 3, "8-10", 120), ex("Overhead press", 3, "8-10", 90), ex("Lat pulldown", 3, "10-12", 90)] },
      { name: "Day 3 — Full body C", exercises: [ex("Walking lunge", 3, "10/leg", 90), ex("Incline dumbbell press", 3, "10-12", 90), ex("Hanging leg raise", 3, "12-15", 60)] },
    ],
  },
  {
    id: "upper-lower-4",
    name: "Upper / lower, 4 days",
    summary: "For intermediate clients building strength and muscle.",
    days: ["Day 1 — Lower", "Day 2 — Upper", "Day 3 — Lower", "Day 4 — Upper"].map((name, d) => ({
      name,
      exercises: POOL.slice(d, d + 4).map((e) => ({ ...e })),
    })),
  },
];

export const GOAL_SUGGESTIONS: readonly string[] = GOALS;

export type Exercise = {
  name: string;
  muscle: string;
  equipment: string;
  /** Whether a demo video is attached. */
  demo: boolean;
  cues: string[];
  custom?: boolean;
  videoUrl?: string;
};

const exr = (name: string, muscle: string, equipment: string, demo: boolean, cues: string[]): Exercise => ({ name, muscle, equipment, demo, cues });

export const LIBRARY: Exercise[] = [
  exr("Back squat", "Quadriceps", "Barbell", true, ["Brace before you descend", "Knees track over toes", "Hips and chest rise together"]),
  exr("Romanian deadlift", "Hamstrings", "Barbell", true, ["Soft knees, push hips back", "Bar stays against the thighs", "Stop when the hamstrings are tight"]),
  exr("Bench press", "Chest", "Barbell", true, ["Shoulder blades pinned back", "Bar to the lower chest", "Feet drive into the floor"]),
  exr("Weighted pull-up", "Lats", "Bodyweight", true, ["Start from a dead hang", "Pull elbows to the ribs", "Chin clears the bar"]),
  exr("Overhead press", "Shoulders", "Barbell", false, ["Squeeze glutes, ribs down", "Press the bar back over the head", "Lock out with biceps by the ears"]),
  exr("Cable row", "Upper back", "Cable", true, ["Tall chest", "Pull to the belly button", "Pause with shoulder blades squeezed"]),
  exr("Walking lunge", "Glutes", "Dumbbell", false, ["Long stride", "Back knee kisses the floor", "Push through the front heel"]),
  exr("Hanging leg raise", "Abdominals", "Bodyweight", true, ["No swinging", "Curl the pelvis up", "Lower slowly"]),
  exr("Leg press", "Quadriceps", "Machine", true, ["Feet shoulder width", "Lower until the hips start to tuck", "Don't lock the knees"]),
  exr("Face pull", "Traps", "Cable", false, ["Rope to the eyebrows", "Elbows high", "Thumbs point back at the end"]),
  exr("Lat pulldown", "Lats", "Cable", true, ["Lean back slightly", "Bar to the upper chest", "Control the return"]),
  exr("Incline dumbbell press", "Chest", "Dumbbell", true, ["Bench at 30 degrees", "Elbows at 45 degrees", "Press up and slightly in"]),
  exr("Goblet squat", "Quadriceps", "Kettlebell", true, ["Hold the bell at the chest", "Elbows inside the knees", "Sit between the heels"]),
  exr("Hip thrust", "Glutes", "Barbell", true, ["Upper back on the bench", "Chin tucked", "Squeeze at the top for a second"]),
  exr("Bulgarian split squat", "Glutes", "Dumbbell", true, ["Rear foot laces down", "Torso leans slightly forward", "Drive through the front foot"]),
  exr("Push-up", "Chest", "Bodyweight", true, ["Body in one straight line", "Hands under shoulders", "Chest to a fist from the floor"]),
  exr("Dumbbell row", "Upper back", "Dumbbell", true, ["Flat back", "Pull the dumbbell to the hip", "No twisting"]),
  exr("Lateral raise", "Shoulders", "Dumbbell", false, ["Slight bend in the elbows", "Lead with the elbows", "Stop at shoulder height"]),
  exr("Plank", "Abdominals", "Bodyweight", true, ["Elbows under shoulders", "Squeeze glutes", "Breathe without sagging"]),
  exr("Kettlebell swing", "Hamstrings", "Kettlebell", true, ["Hinge, don't squat", "Snap the hips", "Bell floats to chest height"]),
  exr("Farmer's carry", "Grip", "Dumbbell", false, ["Stand tall", "Short, quick steps", "Shoulders down and back"]),
  exr("Surya namaskar", "Full body", "Bodyweight", true, ["Move with the breath", "Hands stay planted", "Twelve positions, one flow"]),
];


export type LeadStage = "New" | "Contacted" | "Call booked" | "Trial" | "Converted" | "Lost";

export type Lead = {
  id: string;
  name: string;
  source: string;
  stage: LeadStage;
  /** Next follow-up date. */
  due: string;
  goal: string;
  /** Every touch, oldest first. Kept when the lead converts. */
  history: { date: string; text: string }[];
  lostReason?: string;
};

export const LEADS: Lead[] = [
  { id: "l1", name: "Rohan Kapoor", source: "Instagram", stage: "Call booked", due: isoDaysAhead(1), goal: "Lose 12 kg", history: [{ date: isoDaysAgo(6), text: "DM from the transformation reel" }, { date: isoDaysAgo(3), text: "Sent pricing on WhatsApp" }, { date: isoDaysAgo(1), text: "Call booked for tomorrow 7 pm" }] },
  { id: "l2", name: "Simran Kaur", source: "Referral", stage: "Contacted", due: isoDaysAhead(0), goal: "Post-pregnancy strength", history: [{ date: isoDaysAgo(4), text: "Referred by Priya Nair" }, { date: isoDaysAgo(2), text: "Intro message sent" }] },
  { id: "l3", name: "Abhishek Rao", source: "LinkedIn", stage: "New", due: isoDaysAhead(3), goal: "Build muscle", history: [{ date: isoDaysAgo(1), text: "Filled the website form" }] },
  { id: "l4", name: "Tara Menon", source: "Website", stage: "Trial", due: isoDaysAhead(2), goal: "Run a half marathon", history: [{ date: isoDaysAgo(12), text: "Filled the website form" }, { date: isoDaysAgo(9), text: "Discovery call" }, { date: isoDaysAgo(5), text: "Started a one-week trial" }] },
  { id: "l5", name: "Yash Patel", source: "Instagram", stage: "Contacted", due: isoDaysAhead(5), goal: "Fat loss", history: [{ date: isoDaysAgo(3), text: "Story reply" }, { date: isoDaysAgo(2), text: "Sent the intake form" }] },
  { id: "l6", name: "Neeraj Sinha", source: "Referral", stage: "New", due: isoDaysAgo(1), goal: "Back pain, get stronger", history: [{ date: isoDaysAgo(2), text: "Referred by Arjun Mehta" }] },
  { id: "l7", name: "Pallavi Deshmukh", source: "Website", stage: "Trial", due: isoDaysAhead(1), goal: "Lose 6 kg before a wedding", history: [{ date: isoDaysAgo(14), text: "Filled the website form" }, { date: isoDaysAgo(8), text: "Discovery call" }, { date: isoDaysAgo(6), text: "Started a one-week trial" }] },
  { id: "l8", name: "Karan Oberoi", source: "Instagram", stage: "Converted", due: isoDaysAgo(10), goal: "HYROX prep", history: [{ date: isoDaysAgo(30), text: "DM from a HYROX post" }, { date: isoDaysAgo(20), text: "Trial week" }, { date: isoDaysAgo(12), text: "Paid the first month" }] },
  { id: "l9", name: "Fatima Sheikh", source: "Website", stage: "Lost", due: isoDaysAgo(15), goal: "Fat loss", lostReason: "Price", history: [{ date: isoDaysAgo(25), text: "Filled the website form" }, { date: isoDaysAgo(18), text: "Discovery call" }, { date: isoDaysAgo(15), text: "Chose a cheaper app" }] },
];


export const REVENUE = [
  { month: "Jun", inr: 42000 },
  { month: "Jul", inr: 48500 },
  { month: "Aug", inr: 51000 },
  { month: "Sep", inr: 57500 },
  { month: "Oct", inr: 61000 },
  { month: "Nov", inr: 68000 },
];

export const COACH = {
  name: "Anjali Rao",
  email: "anjali@arcwell.test",
  plan: "Coach",
  clientLimit: 25,
  nextCharge: isoDaysAhead(12),
  feeInr: 999,
  billing: "monthly" as "monthly" | "halfYearly" | "yearly",
};

/** Sample week for the nutrition and recovery tabs until food and sleep logs are wired. */
export const SAMPLE_WEEK = {
  days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  caloriesKcal: [2100, 1950, 2200, 2050, 1800, 2300, 2150],
  calorieTargetKcal: 2000,
  sleepHours: [7.5, 6.2, 8, 7.1, 6.8, 7.9, 7.4],
  sleepTargetHours: 7,
};

/** Clients who have left, with the stage they were in and why. Feeds the journey board and churn. */
export type FormerClient = {
  id: string;
  name: string;
  goal: string;
  joined: string;
  left: string;
  stageAtExit: JourneyStage;
  reason: ChurnReason;
};

export type ChurnReason = "Budget" | "Moved city" | "Injury" | "Lost motivation" | "Reached goal, training alone" | "Switched coach";

export const FORMER_CLIENTS: FormerClient[] = [
  { id: "f01", name: "Rohan Bhatia", goal: "Lose 10 kg", joined: isoDaysAgo(320), left: isoDaysAgo(150), stageAtExit: "ongoing", reason: "Reached goal, training alone" },
  { id: "f02", name: "Meghna Iyer", goal: "Build muscle", joined: isoDaysAgo(210), left: isoDaysAgo(160), stageAtExit: "transformation", reason: "Budget" },
  { id: "f03", name: "Prakash Kumar", goal: "Run 10 km", joined: isoDaysAgo(260), left: isoDaysAgo(120), stageAtExit: "maintenance", reason: "Moved city" },
  { id: "f04", name: "Zoya Mirza", goal: "Fat loss + tone", joined: isoDaysAgo(140), left: isoDaysAgo(125), stageAtExit: "onboarding", reason: "Lost motivation" },
  { id: "f05", name: "Tushar Agarwal", goal: "Post-injury return", joined: isoDaysAgo(190), left: isoDaysAgo(110), stageAtExit: "transformation", reason: "Injury" },
  { id: "f06", name: "Kritika Saini", goal: "Recomposition", joined: isoDaysAgo(300), left: isoDaysAgo(60), stageAtExit: "maintenance", reason: "Reached goal, training alone" },
  { id: "f07", name: "Imran Qureshi", goal: "Get stronger", joined: isoDaysAgo(120), left: isoDaysAgo(70), stageAtExit: "transformation", reason: "Switched coach" },
  { id: "f08", name: "Ankita Joshi", goal: "Lose 8 kg", joined: isoDaysAgo(400), left: isoDaysAgo(30), stageAtExit: "ongoing", reason: "Budget" },
];

/* --------------------------------------------------------------- progress */

/** One body measurement tracked over time: one dated entry per check. */
export type Measurement = { label: string; unit: string; entries: { date: string; value: number }[] };

/** A set of progress photos taken on one day, from the client's app. */
export type PhotoSet = { date: string; angles: string[] };

/**
 * Measurements every three weeks since the transformation began, drifting by a small, client-
 * specific amount so trends differ. Clients still onboarding have none yet.
 */
function sampleMeasurements(c: Client, i: number): Measurement[] {
  if (!c.journey.started.transformation) return [];
  const base = [
    { label: "Waist", unit: "cm", start: 82 + (i % 9) * 2, step: -0.6 - (i % 4) * 0.3 },
    { label: "Hips", unit: "cm", start: 96 + (i % 7) * 2, step: -0.4 - (i % 3) * 0.2 },
    { label: "Chest", unit: "cm", start: 92 + (i % 8) * 2, step: (i % 2 ? 0.3 : -0.2) },
    { label: "Upper arm", unit: "cm", start: 30 + (i % 5), step: (i % 3 ? 0.2 : -0.1) },
  ];
  const count = 5;
  return base.map((m) => ({
    label: m.label,
    unit: m.unit,
    entries: Array.from({ length: count }, (_, k) => ({
      date: isoDaysAgo((count - 1 - k) * 21),
      value: Math.round((m.start + m.step * k + ((i + k) % 3) * 0.2) * 10) / 10,
    })),
  }));
}

export const MEASUREMENTS: Record<string, Measurement[]> = Object.fromEntries(CLIENTS.map((c, i) => [c.id, sampleMeasurements(c, i)]));

/** Progress photos roughly every four weeks, front, side and back. */
export const PHOTO_SETS: Record<string, PhotoSet[]> = Object.fromEntries(
  CLIENTS.map((c, i) => [
    c.id,
    c.journey.started.transformation
      ? Array.from({ length: 2 + (i % 4) }, (_, k) => ({ date: isoDaysAgo(k * 28 + (i % 6)), angles: ["Front", "Side", "Back"] })).reverse()
      : [],
  ]),
);

/* ---------------------------------------------------------------- pricing */

/** Arcwell's plans for coaches. Half-yearly is monthly × 5.5, yearly is monthly × 10. No per-client fees. */
export type Tier = {
  id: "free" | "solo" | "coach" | "business" | "elite";
  name: string;
  clients: string;
  maxClients: number | null;
  monthlyInr: number;
  includes: string[];
};

export const TIERS: Tier[] = [
  { id: "free", name: "Free", clients: "1–3 clients", maxClients: 3, monthlyInr: 0, includes: ["Arcwell mobile app", "3 plan types"] },
  { id: "solo", name: "Solo", clients: "4–7 clients", maxClients: 7, monthlyInr: 499, includes: ["Arcwell mobile app", "All plan types", "Check-ins and messaging"] },
  { id: "coach", name: "Coach", clients: "8–25 clients", maxClients: 25, monthlyInr: 999, includes: ["Everything in Solo", "Web dashboard", "Journey board and business CRM"] },
  { id: "business", name: "Business", clients: "26–40 clients", maxClients: 40, monthlyInr: 1999, includes: ["Everything in Coach", "White-label web workspace", "Assistant coaches"] },
  { id: "elite", name: "Elite", clients: "41+ clients", maxClients: null, monthlyInr: 4999, includes: ["Everything in Business", "AI program assistant", "Unlimited clients"] },
];

export const GST_RATE = 0.18;

export type Invoice = { id: string; date: string; plan: string; period: string; cycle: "monthly" | "halfYearly" | "yearly"; amountInr: number; status: "Paid" | "Due" };

export const INVOICES: Invoice[] = [0, 1, 2, 3, 4, 5].map((k) => ({
  id: `AW-2026-${String(118 - k).padStart(4, "0")}`,
  date: isoDaysAgo(18 + k * 30),
  plan: "Coach, monthly",
  period: `${isoDaysAgo(18 + k * 30)} to ${isoDaysAgo(18 + (k - 1) * 30)}`,
  cycle: "monthly",
  amountInr: 999,
  status: "Paid",
}));

/* -------------------------------------------------------------- food data */

/**
 * Indian foods by household measure. These are sample values for building the screens; the
 * licensed food database replaces them, and its source and licence are recorded with it.
 */
export type Food = {
  id: string;
  name: string;
  /** Other names people search by: regional and Hindi names. */
  aka: string[];
  category: "Grains" | "Dal and legumes" | "Vegetables" | "Dairy" | "Eggs, meat and fish" | "Snacks" | "Fruit" | "Drinks";
  measure: string;
  grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  custom?: boolean;
};

const fd = (id: string, name: string, aka: string[], category: Food["category"], measure: string, grams: number, kcal: number, protein: number, carbs: number, fat: number): Food => ({ id, name, aka, category, measure, grams, kcal, protein, carbs, fat });

export const FOODS: Food[] = [
  fd("roti", "Whole wheat roti", ["chapati", "phulka", "rotli"], "Grains", "1 roti", 40, 120, 3.6, 20, 3),
  fd("rice", "Steamed rice", ["chawal", "annam", "bhaat"], "Grains", "1 katori", 150, 195, 4, 42, 0.5),
  fd("jeera-rice", "Jeera rice", ["cumin rice"], "Grains", "1 katori", 150, 230, 4, 40, 6),
  fd("idli", "Idli", ["iddli"], "Grains", "1 piece", 40, 58, 2, 12, 0.2),
  fd("dosa", "Plain dosa", ["dosai", "dosey"], "Grains", "1 piece", 80, 168, 4, 28, 4),
  fd("poha", "Poha", ["aval", "chivda", "atukulu"], "Grains", "1 katori", 150, 250, 4.5, 40, 8),
  fd("upma", "Rava upma", ["uppittu", "kharabath"], "Grains", "1 katori", 150, 240, 5, 36, 8),
  fd("oats", "Oats porridge with milk", ["daliya"], "Grains", "1 katori", 200, 230, 9, 32, 7),
  fd("dal", "Toor dal", ["arhar dal", "tuvar", "paruppu", "pappu"], "Dal and legumes", "1 katori", 150, 150, 9, 22, 3),
  fd("moong", "Moong dal", ["pesarapappu", "hesaru bele"], "Dal and legumes", "1 katori", 150, 140, 9.5, 20, 2.5),
  fd("rajma", "Rajma curry", ["kidney beans"], "Dal and legumes", "1 katori", 150, 210, 10, 28, 6),
  fd("chole", "Chole", ["chana masala", "kabuli chana"], "Dal and legumes", "1 katori", 150, 230, 10, 30, 8),
  fd("sambar", "Sambar", ["sambhar", "kuzhambu"], "Dal and legumes", "1 katori", 150, 130, 6, 18, 4),
  fd("paneer", "Paneer", ["cottage cheese", "chhena"], "Dairy", "100 g", 100, 265, 18, 3.5, 20),
  fd("curd", "Curd", ["dahi", "thayir", "perugu", "mosaru"], "Dairy", "1 katori", 150, 90, 5, 7, 4.5),
  fd("milk", "Toned milk", ["doodh", "paal"], "Dairy", "1 glass", 250, 145, 8, 12, 7.5),
  fd("buttermilk", "Buttermilk", ["chaas", "majjige", "mor"], "Drinks", "1 glass", 250, 40, 2.5, 4, 1.5),
  fd("whey", "Whey protein in water", ["protein shake"], "Drinks", "1 scoop", 30, 120, 24, 3, 1.5),
  fd("egg", "Boiled egg", ["anda", "muttai"], "Eggs, meat and fish", "1 piece", 50, 72, 6.3, 0.4, 5),
  fd("egg-white", "Egg white", ["anda safedi"], "Eggs, meat and fish", "1 piece", 33, 17, 3.6, 0.2, 0),
  fd("chicken-curry", "Chicken curry", ["murgh", "kozhi curry"], "Eggs, meat and fish", "1 katori", 150, 245, 24, 6, 14),
  fd("chicken-breast", "Grilled chicken breast", ["tandoori chicken breast"], "Eggs, meat and fish", "100 g", 100, 165, 31, 0, 3.6),
  fd("fish-curry", "Fish curry", ["meen kuzhambu", "machher jhol"], "Eggs, meat and fish", "1 katori", 150, 200, 20, 6, 10),
  fd("bhindi", "Bhindi sabzi", ["okra", "vendakkai", "bendakaya"], "Vegetables", "1 katori", 150, 120, 3, 12, 7),
  fd("palak", "Palak sabzi", ["spinach", "keerai"], "Vegetables", "1 katori", 150, 100, 4, 8, 6),
  fd("mixed-veg", "Mixed vegetable sabzi", ["sabzi", "poriyal", "thoran"], "Vegetables", "1 katori", 150, 130, 3.5, 14, 7),
  fd("salad", "Cucumber tomato salad", ["kachumber"], "Vegetables", "1 katori", 150, 30, 1.2, 6, 0.3),
  fd("banana", "Banana", ["kela", "vazhaipazham"], "Fruit", "1 piece", 120, 105, 1.3, 27, 0.4),
  fd("apple", "Apple", ["seb"], "Fruit", "1 piece", 180, 95, 0.5, 25, 0.3),
  fd("sprouts", "Sprouts chaat", ["moong sprouts", "mulaikattiya payaru"], "Snacks", "1 katori", 100, 110, 8, 18, 1),
  fd("chana", "Roasted chana", ["bhuna chana", "putani"], "Snacks", "1 handful", 30, 110, 6, 17, 2),
  fd("peanuts", "Peanuts", ["moongphali", "kadalai", "shenga"], "Snacks", "1 handful", 30, 170, 7.5, 5, 14),
  fd("samosa", "Samosa", ["singara"], "Snacks", "1 piece", 60, 260, 4, 24, 17),
  fd("chai", "Masala chai with sugar", ["tea", "chaha"], "Drinks", "1 cup", 150, 90, 2.5, 13, 3),
];

export type Recipe = { id: string; name: string; region: string; serving: string; kcal: number; protein: number; carbs: number; fat: number; ingredients: string[]; tags: string[] };

export const RECIPES: Recipe[] = [
  { id: "r1", name: "Paneer bhurji", region: "North India", serving: "1 katori", kcal: 290, protein: 19, carbs: 8, fat: 20, ingredients: ["Paneer 100 g", "Onion", "Tomato", "Capsicum", "1 tsp oil"], tags: ["High protein", "Vegetarian"] },
  { id: "r2", name: "Moong dal chilla", region: "North India", serving: "2 pieces", kcal: 240, protein: 14, carbs: 32, fat: 6, ingredients: ["Moong dal 60 g soaked", "Ginger", "Green chilli", "Coriander"], tags: ["Vegetarian", "Breakfast"] },
  { id: "r3", name: "Egg bhurji", region: "Pan-India", serving: "3 eggs", kcal: 260, protein: 19, carbs: 5, fat: 18, ingredients: ["3 eggs", "Onion", "Tomato", "1 tsp oil"], tags: ["High protein"] },
  { id: "r4", name: "Chicken tikka", region: "Punjab", serving: "150 g", kcal: 250, protein: 38, carbs: 5, fat: 8, ingredients: ["Chicken breast 150 g", "Hung curd", "Tikka masala", "Lemon"], tags: ["High protein", "Low carb"] },
  { id: "r5", name: "Ragi dosa", region: "Karnataka", serving: "2 pieces", kcal: 220, protein: 6, carbs: 40, fat: 4, ingredients: ["Ragi flour 50 g", "Rice flour 20 g", "Curd"], tags: ["Vegetarian", "High fibre"] },
  { id: "r6", name: "Soya chunk pulao", region: "Pan-India", serving: "1 plate", kcal: 380, protein: 22, carbs: 52, fat: 9, ingredients: ["Soya chunks 40 g", "Rice 60 g raw", "Peas", "Whole spices"], tags: ["Vegetarian", "High protein"] },
  { id: "r7", name: "Fish curry with rice", region: "Kerala", serving: "1 plate", kcal: 450, protein: 28, carbs: 50, fat: 14, ingredients: ["Fish 120 g", "Coconut milk", "Kudampuli", "Rice 1 katori"], tags: ["High protein"] },
  { id: "r8", name: "Besan cheela", region: "Rajasthan", serving: "2 pieces", kcal: 230, protein: 11, carbs: 28, fat: 8, ingredients: ["Besan 60 g", "Onion", "Tomato", "Ajwain"], tags: ["Vegetarian", "Breakfast"] },
];

export const MEAL_SLOTS = ["Breakfast", "Lunch", "Evening snack", "Dinner"] as const;

/* ------------------------------------------------------------------- team */

/** People who work in the coach's workspace. Assistants see only the clients assigned to them. */
export type TeamMember = {
  id: string;
  name: string;
  email: string;
  role: "Owner" | "Assistant";
  status: "Active" | "Invited";
  clientIds: string[];
  lastActive: string | null;
};

export const TEAM: TeamMember[] = [
  { id: "t0", name: "Anjali Rao", email: "anjali@arcwell.test", role: "Owner", status: "Active", clientIds: [], lastActive: isoDaysAgo(0) },
  { id: "t1", name: "Rehan Siddiqui", email: "rehan@arcwell.test", role: "Assistant", status: "Active", clientIds: ["c03", "c05", "c09", "c14", "c21"], lastActive: isoDaysAgo(1) },
  { id: "t2", name: "Meenakshi Iyer", email: "meenakshi@arcwell.test", role: "Assistant", status: "Active", clientIds: ["c06", "c10", "c18"], lastActive: isoDaysAgo(3) },
];

/** Every action records who did it, so the owner can see who last touched a client. */
export type Activity = { id: string; who: string; what: string; client?: string; at: string };

export const TEAM_ACTIVITY: Activity[] = [
  { id: "a1", who: "Rehan Siddiqui", what: "reviewed the week 6 check-in", client: "Arjun Mehta", at: isoDaysAgo(1) },
  { id: "a2", who: "Rehan Siddiqui", what: "edited the training plan", client: "Rahul Verma", at: isoDaysAgo(1) },
  { id: "a3", who: "Meenakshi Iyer", what: "replied to a message", client: "Meera Joshi", at: isoDaysAgo(3) },
  { id: "a4", who: "Anjali Rao", what: "assigned 3 clients to Meenakshi Iyer", at: isoDaysAgo(5) },
  { id: "a5", who: "Meenakshi Iyer", what: "reviewed the week 4 check-in", client: "Sneha Kulkarni", at: isoDaysAgo(6) },
];

/* ------------------------------------------------------------- coach page */

/** Sections of the coach's public page that the coach can reorder and hide. */
export type PageSectionKey = "about" | "results" | "how" | "packages" | "faq";

/** Application questions the coach can add on top of the fixed ones. */
export type ExtraQuestionKey = "weight" | "experience" | "diet" | "budget" | "start" | "why";

export type CoachPackage = { name: string; weeks: number; priceInr: number; includes: string[] };

export type CoachPage = {
  /** The address: /c/{handle}. */
  handle: string;
  published: boolean;
  headline: string;
  promise: string;
  bio: string;
  qualifications: string[];
  focus: string[];
  sections: { key: PageSectionKey; shown: boolean }[];
  packages: CoachPackage[];
  faq: { q: string; a: string }[];
  questions: { key: ExtraQuestionKey; on: boolean; required: boolean }[];
  /** What the thank-you screen promises, e.g. "within a day". */
  replyWithin: string;
};

/** Anjali's public page. The backend later stores one per coach. */
export const COACH_PAGE: CoachPage = {
  handle: "anjali-rao",
  published: true,
  headline: "Strength and fat-loss coaching for busy professionals",
  promise: "A plan built around your work hours and home food, and a coach who checks your logs every week.",
  bio: "I've coached working professionals for six years, mostly online. My clients train three or four days a week, eat what their family eats, and track every session in the Arcwell app so we both see what's working.",
  qualifications: ["ACE Certified Personal Trainer", "Precision Nutrition Level 1", "6 years coaching online"],
  focus: ["Fat loss", "Strength", "PCOS-friendly training", "Postpartum return to training"],
  sections: [
    { key: "about", shown: true },
    { key: "results", shown: true },
    { key: "how", shown: true },
    { key: "packages", shown: true },
    { key: "faq", shown: true },
  ],
  packages: [
    { name: "Transformation", weeks: 12, priceInr: 9000, includes: ["Training and diet plan", "Weekly check-in review", "Chat in the Arcwell app"] },
    { name: "Transformation plus", weeks: 16, priceInr: 14000, includes: ["Everything in Transformation", "Fortnightly video call", "Maintenance plan at the end"] },
  ],
  faq: [
    { q: "Do I need a gym?", a: "No. I plan for home with a few dumbbells, or for a gym, depending on what you have." },
    { q: "Will I have to eat differently from my family?", a: "No. Your diet is built from Indian home food in normal household portions." },
    { q: "How do we stay in touch?", a: "Through the Arcwell app: you log workouts and meals, send a weekly check-in, and message me there." },
  ],
  questions: [
    { key: "weight", on: true, required: false },
    { key: "experience", on: true, required: true },
    { key: "diet", on: true, required: true },
    { key: "budget", on: false, required: false },
    { key: "start", on: true, required: false },
    { key: "why", on: true, required: false },
  ],
  replyWithin: "within a day",
};

/* ------------------------------------------------------ transformation stories */

export type StoryTemplate = "before-after" | "numbers" | "timeline" | "quote";
/** How the client is named on the card. */
export type StoryPrivacy = "first-name" | "initials" | "anonymous";
/** The client's answer in the Arcwell app. Only "granted" lets a story leave Arcwell. */
export type StoryConsent = "not-asked" | "asked" | "granted" | "declined";
/** One progress photo: the day it was taken and the angle. */
export type StoryPhoto = { date: string; angle: string };

export type Story = {
  id: string;
  clientId: string;
  template: StoryTemplate;
  before: StoryPhoto | null;
  after: StoryPhoto | null;
  privacy: StoryPrivacy;
  blurFaces: boolean;
  /** The client's words, typed by the coach from a check-in or message. Empty for none. */
  quote: string;
  consent: StoryConsent;
  askedOn?: string;
  answeredOn?: string;
  onCoachPage: boolean;
  createdOn: string;
};

/** Sample stories, one per consent state. Photos point at each client's real photo-set dates. */
const firstAndLastFront = (clientId: string): { before: StoryPhoto | null; after: StoryPhoto | null } => {
  const sets = PHOTO_SETS[clientId] ?? [];
  const a = sets[0];
  const b = sets[sets.length - 1];
  return { before: a ? { date: a.date, angle: "Front" } : null, after: b && b !== a ? { date: b.date, angle: "Front" } : null };
};

export const STORIES: Story[] = [
  {
    id: "s01",
    clientId: "c06",
    template: "before-after",
    ...firstAndLastFront("c06"),
    privacy: "first-name",
    blurFaces: true,
    quote: "I eat the same dal and roti as my family and I'm still lighter than I've been in years.",
    consent: "granted",
    askedOn: isoDaysAgo(30),
    answeredOn: isoDaysAgo(29),
    onCoachPage: true,
    createdOn: isoDaysAgo(31),
  },
  {
    id: "s02",
    clientId: "c09",
    template: "numbers",
    ...firstAndLastFront("c09"),
    privacy: "initials",
    blurFaces: true,
    quote: "",
    consent: "granted",
    askedOn: isoDaysAgo(6),
    answeredOn: isoDaysAgo(5),
    onCoachPage: false,
    createdOn: isoDaysAgo(7),
  },
  {
    id: "s03",
    clientId: "c02",
    template: "before-after",
    ...firstAndLastFront("c02"),
    privacy: "first-name",
    blurFaces: false,
    quote: "",
    consent: "asked",
    askedOn: isoDaysAgo(19),
    onCoachPage: false,
    createdOn: isoDaysAgo(19),
  },
  {
    id: "s04",
    clientId: "c05",
    template: "timeline",
    ...firstAndLastFront("c05"),
    privacy: "first-name",
    blurFaces: true,
    quote: "",
    consent: "declined",
    askedOn: isoDaysAgo(40),
    answeredOn: isoDaysAgo(38),
    onCoachPage: false,
    createdOn: isoDaysAgo(41),
  },
];

/* ---------------------------------------------------------- sales pipeline */

/** How a sales call ended. Recorded by whoever took the call. */
export type CallOutcome = "converted" | "follow-up" | "not-a-fit" | "no-show";

/** A sales call booked on a lead. `at` is a local date and time, yyyy-mm-ddThh:mm. */
export type SalesCall = {
  id: string;
  leadId: string;
  at: string;
  /** Who takes the call: the owner or an assistant, by name. */
  owner: string;
  outcome?: CallOutcome;
  note?: string;
};

/** Leads closed in earlier weeks, so conversion by source has enough history to read. */
export const PAST_LEADS: Lead[] = [
  { id: "l10", name: "Aisha Khan", source: "Instagram", stage: "Converted", due: isoDaysAgo(40), goal: "Fat loss + tone", history: [{ date: isoDaysAgo(52), text: "DM from a transformation reel" }, { date: isoDaysAgo(48), text: "Discovery call" }, { date: isoDaysAgo(41), text: "Paid the first month" }] },
  { id: "l11", name: "Harsha Vardhan", source: "Instagram", stage: "Converted", due: isoDaysAgo(60), goal: "Build muscle", history: [{ date: isoDaysAgo(70), text: "Comment on a reel" }, { date: isoDaysAgo(66), text: "Discovery call" }, { date: isoDaysAgo(61), text: "Paid the first month" }] },
  { id: "l12", name: "Mohit Arora", source: "Instagram", stage: "Lost", due: isoDaysAgo(35), goal: "Lose 10 kg", lostReason: "Price", history: [{ date: isoDaysAgo(44), text: "Story reply" }, { date: isoDaysAgo(40), text: "Sent pricing on WhatsApp" }, { date: isoDaysAgo(35), text: "Said it is too expensive for now" }] },
  { id: "l13", name: "Zoya Mirza", source: "Instagram", stage: "Lost", due: isoDaysAgo(20), goal: "Get toned", lostReason: "Not a fit", history: [{ date: isoDaysAgo(27), text: "DM from an ad" }, { date: isoDaysAgo(22), text: "Discovery call: wants a gym trainer in person" }] },
  { id: "l14", name: "Varun Malhotra", source: "Website", stage: "Converted", due: isoDaysAgo(50), goal: "Recomposition", history: [{ date: isoDaysAgo(62), text: "Filled the website form" }, { date: isoDaysAgo(58), text: "Discovery call" }, { date: isoDaysAgo(51), text: "Started coaching" }] },
  { id: "l15", name: "Prakash Iyer", source: "Website", stage: "Lost", due: isoDaysAgo(30), goal: "Lose 5 kg", lostReason: "No reply", history: [{ date: isoDaysAgo(38), text: "Filled the website form" }, { date: isoDaysAgo(34), text: "Intro message sent" }] },
  { id: "l16", name: "Gauri Kulkarni", source: "Website", stage: "Lost", due: isoDaysAgo(24), goal: "Get stronger", lostReason: "Not ready", history: [{ date: isoDaysAgo(33), text: "Filled the website form" }, { date: isoDaysAgo(29), text: "Discovery call" }] },
  { id: "l17", name: "Neha Singh", source: "Referral", stage: "Converted", due: isoDaysAgo(45), goal: "Run 10 km", history: [{ date: isoDaysAgo(55), text: "Referred by Kavya Iyer" }, { date: isoDaysAgo(50), text: "Discovery call" }, { date: isoDaysAgo(46), text: "Paid the first month" }] },
];

/** Sample calls: one later today, one tomorrow, one yesterday still without an outcome, and past ones. */
export const SALES_CALLS: SalesCall[] = [
  { id: "k1", leadId: "l1", at: `${isoDaysAhead(1)}T19:00`, owner: "Anjali Rao" },
  { id: "k2", leadId: "l2", at: `${isoDaysAhead(0)}T18:30`, owner: "Rehan Siddiqui" },
  { id: "k3", leadId: "l6", at: `${isoDaysAgo(1)}T17:00`, owner: "Anjali Rao" },
  { id: "k4", leadId: "l4", at: `${isoDaysAgo(9)}T19:30`, owner: "Anjali Rao", outcome: "follow-up", note: "Wants to try a week first" },
  { id: "k5", leadId: "l7", at: `${isoDaysAgo(8)}T12:00`, owner: "Meenakshi Iyer", outcome: "follow-up", note: "Starting a trial week" },
  { id: "k6", leadId: "l9", at: `${isoDaysAgo(18)}T20:00`, owner: "Anjali Rao", outcome: "follow-up", note: "Thinking about the price" },
  { id: "k7", leadId: "l10", at: `${isoDaysAgo(48)}T18:00`, owner: "Anjali Rao", outcome: "converted" },
  { id: "k8", leadId: "l11", at: `${isoDaysAgo(66)}T19:00`, owner: "Rehan Siddiqui", outcome: "converted" },
  { id: "k9", leadId: "l13", at: `${isoDaysAgo(22)}T17:30`, owner: "Anjali Rao", outcome: "not-a-fit", note: "Wants a trainer in person" },
  { id: "k10", leadId: "l14", at: `${isoDaysAgo(58)}T19:00`, owner: "Anjali Rao", outcome: "converted" },
  { id: "k11", leadId: "l16", at: `${isoDaysAgo(29)}T18:00`, owner: "Meenakshi Iyer", outcome: "follow-up", note: "Will decide after exams" },
  { id: "k12", leadId: "l17", at: `${isoDaysAgo(50)}T07:30`, owner: "Anjali Rao", outcome: "converted" },
];

/** The coach's monthly income goal. Editable on Business → Overview. */
export const COACH_GOAL = { monthlyInr: 100000 };

/* ------------------------------------------------------------------ intake (Phase 17) */

export type DietType = "veg" | "egg" | "non-veg" | "jain" | "vegan";
export type InjuryArea = "neck" | "shoulder" | "elbow" | "wrist" | "upper back" | "lower back" | "hip" | "knee" | "ankle";
export type ParqKey = "heart" | "chestActive" | "chestRest" | "dizzy" | "boneJoint" | "bpMedicine" | "doctorSaidNo";

export type Injury = {
  area: InjuryArea;
  side?: "left" | "right" | "both";
  /** In the client's words, e.g. "2023, playing cricket". */
  when: string;
  /** Pain right now, 0 to 10. */
  pain: number;
  note?: string;
};

/**
 * What the client answers in the Arcwell app when they join. Basics, health, readiness and
 * injuries are always asked; diet, lifestyle, training and goal can be switched off by the coach.
 */
export type IntakeAnswers = {
  basics: { dob: string; heightCm: number; weightKg: number; sex: "female" | "male" | "other"; occupation: string; city: string };
  health: {
    conditions: ("diabetes" | "thyroid" | "pcos" | "bp" | "heart")[];
    otherCondition?: string;
    medication: string;
    pregnancy: "no" | "pregnant" | "postpartum";
    postpartumMonths?: number;
    surgeries: string;
  };
  readiness: Record<ParqKey, boolean>;
  injuries: Injury[];
  diet?: { type: DietType; allergies: string[]; dislikes: string[]; mealsPerDay: number; fastingDays: string[] };
  lifestyle?: { sleepHours: number; steps: number; shift: "day" | "night" | "rotating"; stress: 1 | 2 | 3 | 4 | 5; alcohol: "never" | "sometimes" | "weekly"; smoking: boolean };
  training?: { experience: string; where: "home" | "gym"; homeKit: string[]; daysPerWeek: number; sessionMinutes: number };
  goal?: { goal: string; target: string; deadline: string; whyNow: string };
  custom?: { question: string; answer: string }[];
};

/** One complete set of answers. Updates add a version; earlier ones stay as history. */
export type IntakeVersion = { submittedOn: string; answers: IntakeAnswers };

/** The coach's record that a doctor cleared the client to train, with what the doctor said. */
export type DoctorClearance = { date: string; note: string };

export type IntakeRecord = {
  clientId: string;
  /** Oldest first. */
  versions: IntakeVersion[];
  clearance: DoctorClearance | null;
  /** Set when the coach asked for updated answers and the client hasn't sent them yet. */
  updateRequestedOn: string | null;
};

const NO_PARQ: Record<ParqKey, boolean> = { heart: false, chestActive: false, chestRest: false, dizzy: false, boneJoint: false, bpMedicine: false, doctorSaidNo: false };
const joinedOn = (id: string) => CLIENTS.find((c) => c.id === id)?.joined ?? isoDaysAgo(30);
/** A date some days after another, never later than today. */
const daysAfter = (iso: string, n: number) => {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + n);
  return t > new Date() ? localIso(new Date()) : localIso(t);
};

export const INTAKES: IntakeRecord[] = [
  {
    clientId: "c02",
    versions: [
      {
        submittedOn: joinedOn("c02"),
        answers: {
          basics: { dob: "1993-04-18", heightCm: 158, weightKg: 68, sex: "female", occupation: "Teacher", city: "Kochi" },
          health: { conditions: ["thyroid"], medication: "Thyronorm 50 mcg every morning", pregnancy: "postpartum", postpartumMonths: 8, surgeries: "C-section, 8 months ago" },
          readiness: NO_PARQ,
          injuries: [{ area: "lower back", when: "Since the pregnancy", pain: 3, note: "Stiff after long days of standing" }],
          diet: { type: "veg", allergies: [], dislikes: ["Mushroom"], mealsPerDay: 4, fastingDays: ["Monday"] },
          lifestyle: { sleepHours: 5.5, steps: 5200, shift: "day", stress: 4, alcohol: "never", smoking: false },
          training: { experience: "New to training", where: "home", homeKit: ["Dumbbells", "Mat"], daysPerWeek: 3, sessionMinutes: 30 },
          goal: { goal: "Lose the pregnancy weight", target: "60 kg", deadline: "By her daughter's first birthday", whyNow: "I want my energy back" },
        },
      },
    ],
    clearance: { date: daysAfter(joinedOn("c02"), 6), note: "Dr. Lekha Menon (gynaecologist) cleared her for strength training. No heavy core work or jumping for 3 more months." },
    updateRequestedOn: null,
  },
  {
    clientId: "c03",
    versions: [
      {
        submittedOn: joinedOn("c03"),
        answers: {
          basics: { dob: "1990-11-02", heightCm: 176, weightKg: 88, sex: "male", occupation: "Software engineer", city: "Bengaluru" },
          health: { conditions: [], medication: "", pregnancy: "no", surgeries: "" },
          readiness: { ...NO_PARQ, boneJoint: true },
          injuries: [{ area: "knee", side: "left", when: "Last year, playing football", pain: 8, note: "Hurts going down stairs" }],
          diet: { type: "non-veg", allergies: [], dislikes: ["Bitter gourd"], mealsPerDay: 3, fastingDays: [] },
          lifestyle: { sleepHours: 6.5, steps: 4000, shift: "day", stress: 3, alcohol: "sometimes", smoking: false },
          training: { experience: "1–3 years", where: "home", homeKit: ["Dumbbells", "Bench"], daysPerWeek: 4, sessionMinutes: 45 },
          goal: { goal: "Build muscle", target: "Visible abs", deadline: "Six months", whyNow: "Turning 36 and want to feel strong" },
        },
      },
      {
        submittedOn: isoDaysAgo(3),
        answers: {
          basics: { dob: "1990-11-02", heightCm: 176, weightKg: 85, sex: "male", occupation: "Software engineer", city: "Bengaluru" },
          health: { conditions: [], medication: "", pregnancy: "no", surgeries: "" },
          readiness: { ...NO_PARQ, boneJoint: true },
          injuries: [{ area: "knee", side: "left", when: "Last year, playing football", pain: 7, note: "Better on flat ground, still sore on stairs" }],
          diet: { type: "non-veg", allergies: [], dislikes: ["Bitter gourd"], mealsPerDay: 4, fastingDays: [] },
          lifestyle: { sleepHours: 7, steps: 6500, shift: "day", stress: 3, alcohol: "sometimes", smoking: false },
          training: { experience: "1–3 years", where: "home", homeKit: ["Dumbbells", "Bench"], daysPerWeek: 4, sessionMinutes: 45 },
          goal: { goal: "Build muscle", target: "Visible abs", deadline: "Six months", whyNow: "Turning 36 and want to feel strong" },
        },
      },
    ],
    clearance: null,
    updateRequestedOn: null,
  },
  {
    clientId: "c04",
    versions: [
      {
        submittedOn: joinedOn("c04"),
        answers: {
          basics: { dob: "1996-07-21", heightCm: 162, weightKg: 61, sex: "female", occupation: "Chartered accountant", city: "Ahmedabad" },
          health: { conditions: ["thyroid"], medication: "Eltroxin 75 mcg", pregnancy: "no", surgeries: "" },
          readiness: NO_PARQ,
          injuries: [],
          diet: { type: "jain", allergies: ["Peanuts"], dislikes: ["Brinjal"], mealsPerDay: 3, fastingDays: ["Paryushan (8 days a year)", "Chaturdashi"] },
          lifestyle: { sleepHours: 7, steps: 8000, shift: "day", stress: 3, alcohol: "never", smoking: false },
          training: { experience: "Under 1 year", where: "gym", homeKit: [], daysPerWeek: 3, sessionMinutes: 60 },
          goal: { goal: "Get stronger", target: "10 push-ups", deadline: "March", whyNow: "Desk job is making my back stiff" },
        },
      },
    ],
    clearance: null,
    updateRequestedOn: null,
  },
  {
    clientId: "c05",
    versions: [
      {
        submittedOn: joinedOn("c05"),
        answers: {
          basics: { dob: "1981-02-09", heightCm: 171, weightKg: 94, sex: "male", occupation: "Bank manager", city: "Lucknow" },
          health: { conditions: ["bp", "diabetes"], medication: "Amlodipine 5 mg, Metformin 500 mg", pregnancy: "no", surgeries: "" },
          readiness: { ...NO_PARQ, dizzy: true, bpMedicine: true },
          injuries: [],
          diet: { type: "egg", allergies: [], dislikes: [], mealsPerDay: 3, fastingDays: ["Tuesday"] },
          lifestyle: { sleepHours: 6, steps: 3500, shift: "day", stress: 4, alcohol: "weekly", smoking: false },
          training: { experience: "New to training", where: "gym", homeKit: [], daysPerWeek: 3, sessionMinutes: 45 },
          goal: { goal: "Lose 8 kg", target: "86 kg", deadline: "Before Diwali", whyNow: "My doctor asked me to" },
        },
      },
    ],
    clearance: null,
    updateRequestedOn: null,
  },
  {
    clientId: "c06",
    versions: [
      {
        submittedOn: joinedOn("c06"),
        answers: {
          basics: { dob: "1988-09-30", heightCm: 160, weightKg: 72, sex: "female", occupation: "Homemaker", city: "Pune" },
          health: { conditions: ["pcos"], medication: "", pregnancy: "no", surgeries: "" },
          readiness: NO_PARQ,
          injuries: [],
          diet: { type: "veg", allergies: [], dislikes: [], mealsPerDay: 4, fastingDays: ["Ekadashi"] },
          lifestyle: { sleepHours: 7, steps: 6000, shift: "day", stress: 2, alcohol: "never", smoking: false },
          training: { experience: "New to training", where: "home", homeKit: ["Bands"], daysPerWeek: 3, sessionMinutes: 30 },
          goal: { goal: "Fat loss + tone", target: "65 kg", deadline: "No rush", whyNow: "Kids are older, time for me" },
        },
      },
      {
        submittedOn: isoDaysAgo(9),
        answers: {
          basics: { dob: "1988-09-30", heightCm: 160, weightKg: 66, sex: "female", occupation: "Homemaker", city: "Pune" },
          health: { conditions: ["pcos"], medication: "", pregnancy: "no", surgeries: "" },
          readiness: NO_PARQ,
          injuries: [],
          diet: { type: "veg", allergies: [], dislikes: [], mealsPerDay: 4, fastingDays: ["Ekadashi"] },
          lifestyle: { sleepHours: 7.5, steps: 9000, shift: "day", stress: 2, alcohol: "never", smoking: false },
          training: { experience: "Under 1 year", where: "home", homeKit: ["Bands", "Dumbbells"], daysPerWeek: 4, sessionMinutes: 40 },
          goal: { goal: "Fat loss + tone", target: "62 kg", deadline: "No rush", whyNow: "Seeing results, want to keep going" },
        },
      },
    ],
    clearance: null,
    updateRequestedOn: null,
  },
  {
    clientId: "c07",
    versions: [
      {
        submittedOn: joinedOn("c07"),
        answers: {
          basics: { dob: "1975-12-14", heightCm: 174, weightKg: 82, sex: "male", occupation: "Business owner", city: "Surat" },
          health: { conditions: ["bp"], medication: "Metoprolol 25 mg (beta blocker)", pregnancy: "no", surgeries: "" },
          readiness: NO_PARQ,
          injuries: [{ area: "shoulder", side: "right", when: "2022", pain: 2 }],
          diet: { type: "non-veg", allergies: [], dislikes: [], mealsPerDay: 3, fastingDays: [] },
          lifestyle: { sleepHours: 6, steps: 7000, shift: "day", stress: 4, alcohol: "weekly", smoking: true },
          training: { experience: "3+ years", where: "gym", homeKit: [], daysPerWeek: 5, sessionMinutes: 60 },
          goal: { goal: "Get stronger", target: "100 kg deadlift", deadline: "This year", whyNow: "" },
        },
      },
    ],
    clearance: null,
    updateRequestedOn: isoDaysAgo(2),
  },
  {
    clientId: "c09",
    versions: [
      {
        submittedOn: joinedOn("c09"),
        answers: {
          basics: { dob: "1998-05-05", heightCm: 181, weightKg: 77, sex: "male", occupation: "Nurse", city: "Hyderabad" },
          health: { conditions: [], medication: "", pregnancy: "no", surgeries: "" },
          readiness: NO_PARQ,
          injuries: [{ area: "lower back", when: "2021, lifting a patient", pain: 1 }],
          diet: { type: "egg", allergies: [], dislikes: [], mealsPerDay: 5, fastingDays: [] },
          lifestyle: { sleepHours: 6, steps: 11000, shift: "rotating", stress: 3, alcohol: "never", smoking: false },
          training: { experience: "1–3 years", where: "gym", homeKit: [], daysPerWeek: 4, sessionMinutes: 60 },
          goal: { goal: "Build muscle", target: "80 kg lean", deadline: "Six months", whyNow: "" },
        },
      },
    ],
    clearance: null,
    updateRequestedOn: null,
  },
  {
    clientId: "c10",
    versions: [
      {
        submittedOn: joinedOn("c10"),
        answers: {
          basics: { dob: "1995-01-27", heightCm: 165, weightKg: 58, sex: "female", occupation: "Designer", city: "Mumbai" },
          health: { conditions: [], medication: "", pregnancy: "no", surgeries: "" },
          readiness: NO_PARQ,
          injuries: [],
          diet: { type: "vegan", allergies: ["Soy"], dislikes: [], mealsPerDay: 3, fastingDays: [] },
          lifestyle: { sleepHours: 8, steps: 9500, shift: "day", stress: 2, alcohol: "sometimes", smoking: false },
          training: { experience: "Under 1 year", where: "home", homeKit: ["Bands", "Kettlebell"], daysPerWeek: 3, sessionMinutes: 40 },
          goal: { goal: "Run 10 km", target: "Under 60 min", deadline: "Mumbai marathon in January", whyNow: "Signed up with friends" },
        },
      },
    ],
    clearance: null,
    updateRequestedOn: null,
  },
];

/** A client's intake record, or undefined when they haven't filled it in the app yet. */
export const findIntake = (clientId: string): IntakeRecord | undefined => INTAKES.find((r) => r.clientId === clientId.replace(COPY_ID, ""));

/* -------------------------------------------------------- booking calendar */

/**
 * The coach's weekly hours for calls (Phase 20C). Sample values: the coach changes them in
 * Settings › Calendar. Call lengths follow the phase spec: sales 20 minutes, check-in 30.
 */
export const COACH_AVAILABILITY: import("./booking").Availability = {
  days: [
    ...Array.from({ length: 5 }, () => ({ on: true, from: "17:00", to: "21:00" })),
    { on: true, from: "09:00", to: "12:00" },
    { on: false, from: "09:00", to: "12:00" },
  ],
  types: [
    { key: "sales", name: "Free consult call", minutes: 20 },
    { key: "checkin", name: "Check-in call", minutes: 30 },
  ],
  bufferMin: 10,
  noticeHours: 12,
  onCoachPage: true,
};

/* ------------------------------------------------------------ lift videos (Phase 25) */

/** A shape drawn on a paused frame, in 0–1 coordinates of the video, so it fits any size. */
export type DrawShape = { tool: "pen" | "line" | "circle"; points: [number, number][] };

/** A coach's note pinned to a moment of a clip, with an optional drawing on that frame. */
export type VideoComment = { id: string; at: number; text: string; drawing?: DrawShape[] };

/**
 * A set the client filmed in the Arcwell app, with what was planned for it and what they logged.
 * Sample clips are abstract shapes made for this demo; real clips come from the app.
 */
export type LiftVideo = {
  id: string;
  clientId: string;
  clientName: string;
  exercise: string;
  day: string;
  setNo: number;
  planned: { reps: string; load?: string; rpe?: [number, number] };
  logged: { reps: string; load?: string; rpe?: number };
  sentAt: string;
  seconds: number;
  src: string;
  /** What the phone sent. iPhones can send HEVC .mov, which most browsers can't play. */
  mime: string;
  clientNote?: string;
  reviewed: boolean;
  comments: VideoComment[];
};

function isoHoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600_000).toISOString();
}

const who = (i: number) => ({ clientId: (CLIENTS[i] as Client).id, clientName: (CLIENTS[i] as Client).name });

export const LIFT_VIDEOS: LiftVideo[] = [
  {
    id: "v1", ...who(1), exercise: "Back squat", day: "Day 1 — Lower", setNo: 3,
    planned: { reps: "5", load: "62.5 kg", rpe: [8, 8] }, logged: { reps: "5", load: "62.5 kg", rpe: 9 },
    sentAt: isoHoursAgo(3), seconds: 8, src: "/samples/lifts/squat-priya-1.mp4", mime: "video/mp4",
    clientNote: "Rep 4 felt like my knees caved in. Is that okay?", reviewed: false, comments: [],
  },
  {
    id: "v6", ...who(6), exercise: "Front squat", day: "Day 3 — Lower", setNo: 2,
    planned: { reps: "6", load: "50 kg", rpe: [7, 8] }, logged: { reps: "6", load: "50 kg", rpe: 8 },
    sentAt: isoHoursAgo(5), seconds: 9, src: "/samples/lifts/front-squat-vikram.mov", mime: "video/quicktime",
    reviewed: false, comments: [],
  },
  {
    id: "v2", ...who(2), exercise: "Bench press", day: "Day 2 — Upper", setNo: 2,
    planned: { reps: "6-8", load: "40 kg", rpe: [7, 8] }, logged: { reps: "8", load: "40 kg", rpe: 8 },
    sentAt: isoHoursAgo(26), seconds: 6, src: "/samples/lifts/bench-arjun.mp4", mime: "video/mp4",
    reviewed: false, comments: [],
  },
  {
    id: "v3", ...who(3), exercise: "Back squat", day: "Day 1 — Lower", setNo: 1,
    planned: { reps: "3", load: "70 kg", rpe: [8, 8] }, logged: { reps: "3", load: "72.5 kg", rpe: 8.5 },
    sentAt: isoHoursAgo(30), seconds: 7, src: "/samples/lifts/deadlift-kavya.mp4", mime: "video/mp4",
    clientNote: "Top set. Went a bit heavier, felt good.", reviewed: false, comments: [],
  },
  {
    id: "v4", ...who(4), exercise: "Overhead press", day: "Day 4 — Upper", setNo: 1,
    planned: { reps: "8-10", rpe: [7, 8] }, logged: { reps: "9", load: "25 kg", rpe: 8 },
    sentAt: isoHoursAgo(50), seconds: 6, src: "/samples/lifts/press-rahul.mp4", mime: "video/mp4",
    reviewed: false, comments: [],
  },
  {
    id: "v0", ...who(1), exercise: "Back squat", day: "Day 1 — Lower", setNo: 3,
    planned: { reps: "5", load: "57.5 kg", rpe: [8, 8] }, logged: { reps: "5", load: "57.5 kg", rpe: 8 },
    sentAt: isoHoursAgo(9 * 24), seconds: 8, src: "/samples/lifts/squat-priya-0.mp4", mime: "video/mp4",
    reviewed: true,
    comments: [
      { id: "c0a", at: 1.6, text: "Good depth here, hips just below the knees.", drawing: [{ tool: "line", points: [[0.2, 0.74], [0.8, 0.74]] }] },
      { id: "c0b", at: 4.8, text: "Brace before you start down: big breath, then go." },
    ],
  },
  {
    id: "v5", ...who(5), exercise: "Romanian deadlift", day: "Day 2 — Upper", setNo: 2,
    planned: { reps: "8-10", load: "50 kg", rpe: [7, 8] }, logged: { reps: "10", load: "50 kg", rpe: 7 },
    sentAt: isoHoursAgo(4 * 24), seconds: 7, src: "/samples/lifts/rdl-meera.mp4", mime: "video/mp4",
    reviewed: true,
    comments: [{ id: "c5a", at: 2.2, text: "Bar stays close to the legs. Keep it there.", drawing: [{ tool: "circle", points: [[0.5, 0.55], [0.62, 0.55]] }] }],
  },
];
