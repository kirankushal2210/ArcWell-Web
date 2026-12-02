import { SettingsWorkspace, type SettingsTab } from "@/components/SettingsWorkspace";
import { CLIENTS, COACH, COACH_AVAILABILITY, COACH_PAGE, LEADS, TEAM, TEAM_ACTIVITY } from "@/lib/data";
import { planUsage } from "@/lib/domain";

export const metadata = { title: "Settings — Arcwell" };

const TABS: SettingsTab[] = ["profile", "reminders", "calendar", "page", "team", "branding"];

/** `?tab=page` or `?tab=reminders` opens a section directly, e.g. from "Edit your coach page" on Today. */
export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const initialTab = TABS.find((t) => t === tab) ?? "profile";
  return (
    <SettingsWorkspace
      coach={COACH}
      usage={planUsage(CLIENTS, COACH.clientLimit)}
      team={TEAM}
      activity={TEAM_ACTIVITY}
      clients={CLIENTS}
      leads={LEADS}
      coachPage={COACH_PAGE}
      availability={COACH_AVAILABILITY}
      initialTab={initialTab}
    />
  );
}
