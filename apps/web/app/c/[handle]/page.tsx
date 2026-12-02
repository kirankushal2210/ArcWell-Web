import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CoachPageClosed, CoachPageView } from "@/components/CoachPage";
import { CLIENTS, COACH, COACH_AVAILABILITY, COACH_PAGE, MEASUREMENTS, SALES_CALLS, STORIES } from "@/lib/data";
import { busyFor } from "@/lib/booking";
import { sourceFromQuery } from "@/lib/domain";
import { publicStoryCards } from "@/lib/stories";

type Props = { params: Promise<{ handle: string }>; searchParams: Promise<{ src?: string }> };

/** Until the backend stores a page per coach, the one sample page answers to its handle. */
const pageFor = (handle: string) => (handle === COACH_PAGE.handle ? COACH_PAGE : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = pageFor((await params).handle);
  if (!page) return { title: "Coach not found — Arcwell" };
  return { title: `${COACH.name}: ${page.headline}`, description: page.promise };
}

/** The coach's public page: the address in their Instagram bio. No sign-in. */
export default async function PublicCoachPage({ params, searchParams }: Props) {
  const { handle } = await params;
  const { src } = await searchParams;
  const page = pageFor(handle);
  if (!page) notFound();
  return (
    <main className="min-h-screen bg-bg">
      {page.published ? <CoachPageView page={page} coachName={COACH.name} source={sourceFromQuery(src)} stories={publicStoryCards(STORIES, CLIENTS, MEASUREMENTS)}
          availability={COACH_AVAILABILITY}
          busy={busyFor(SALES_CALLS, COACH.name, COACH_AVAILABILITY)}
        /> : <CoachPageClosed coachName={COACH.name} />}
    </main>
  );
}
