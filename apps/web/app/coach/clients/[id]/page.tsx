import { notFound } from "next/navigation";
import Link from "next/link";
import { ProfileTabs, type ProfileTab } from "@/components/ProfileTabs";
import { Icon } from "@/components/icons";
import { CHECK_INS, COACH, LIFT_VIDEOS, MEASUREMENTS, MESSAGES, PHOTO_SETS, PLANS, SAMPLE_WEEK, STORIES, findClient, findIntake } from "@/lib/data";
import { isoLocal } from "@/lib/domain";

/** `?tab=intake` (or workouts, body, diet…) opens that tab, e.g. from the AI draft page to record a clearance. */
const TAB_PARAM: Record<string, ProfileTab> = {
  overview: "Overview",
  intake: "Intake",
  journey: "Journey",
  body: "Body & photos",
  workouts: "Workouts",
  diet: "Diet",
  recovery: "Recovery",
};

/**
 * The client's name as the tab title. An unknown id answers "not found" here, before the coach
 * area's loading screen starts streaming, so the response is a real 404 and not a 200.
 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const client = findClient((await params).id);
  if (!client) notFound();
  return { title: `${client.name} — Arcwell` };
}

export default async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab } = await searchParams;
  const client = findClient(id);
  if (!client) notFound();

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-4">
        <Link href="/coach" className="inline-flex items-center gap-1 text-base text-muted transition-colors duration-[120ms] ease-quiet hover:text-brandInk">
          <Icon name="chevron" size={14} className="rotate-180" />
          All clients
        </Link>
      </nav>
      <ProfileTabs
        client={client}
        plan={PLANS.find((p) => p.clientId === client.id)}
        checkIns={CHECK_INS.filter((k) => k.clientId === client.id)}
        messages={MESSAGES.filter((m) => m.clientId === client.id)}
        week={SAMPLE_WEEK}
        measurements={MEASUREMENTS[client.id] ?? []}
        photos={PHOTO_SETS[client.id] ?? []}
        stories={STORIES.filter((s) => s.clientId === client.id)}
        coachName={COACH.name}
        intake={findIntake(client.id) ?? null}
        videos={LIFT_VIDEOS.filter((v) => v.clientId === client.id)}
        initialTab={(tab && TAB_PARAM[tab]) || "Overview"}
        today={isoLocal(new Date())}
      />
    </>
  );
}
