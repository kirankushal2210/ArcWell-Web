import { BusinessWorkspace, type BusinessTab } from "@/components/BusinessWorkspace";
import { CLIENTS, COACH, COACH_AVAILABILITY, COACH_GOAL, COACH_PAGE, FORMER_CLIENTS, LEADS, MEASUREMENTS, PAST_LEADS, PHOTO_SETS, REVENUE, SALES_CALLS, STORIES, TEAM } from "@/lib/data";

export const metadata = { title: "Business — Arcwell" };

const TABS: BusinessTab[] = ["overview", "leads", "money", "stories", "churn"];

/**
 * `?tab=leads` opens a section directly, e.g. from "New applications" on Today, and
 * `&lead=<id>` opens that lead, e.g. from a call on Today.
 */
export default async function BusinessPage({ searchParams }: { searchParams: Promise<{ tab?: string; lead?: string }> }) {
  const { tab, lead } = await searchParams;
  // The owner first, then active assistants: everyone who can take a sales call.
  const callers = TEAM.filter((m) => m.status === "Active").sort((a, b) => Number(b.role === "Owner") - Number(a.role === "Owner")).map((m) => m.name);
  return (
    <BusinessWorkspace
      clients={CLIENTS}
      leads={[...LEADS, ...PAST_LEADS]}
      calls={SALES_CALLS}
      goalInr={COACH_GOAL.monthlyInr}
      callers={callers.length ? callers : [COACH.name]}
      revenue={REVENUE}
      former={FORMER_CLIENTS}
      coachPage={COACH_PAGE}
      stories={STORIES}
      measurements={MEASUREMENTS}
      photoSets={PHOTO_SETS}
      coachName={COACH.name}
      initialTab={TABS.find((t) => t === tab) ?? (lead ? "leads" : "overview")}
      initialLead={lead}
      availability={COACH_AVAILABILITY}
    />
  );
}
