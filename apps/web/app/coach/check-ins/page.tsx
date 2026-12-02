import { CheckInsArea } from "@/components/CheckInsArea";
import { PageTitle } from "@/components/ui";
import { CHECK_INS, CLIENTS, LIFT_VIDEOS } from "@/lib/data";

export const metadata = { title: "Check-ins — Arcwell" };

/**
 * `?client={id}` opens that client's check-in, e.g. from "Review check-in" on a client profile.
 * `?tab=videos` opens lift videos, and `&video={id}` one clip.
 */
export default async function CheckInsPage({ searchParams }: { searchParams: Promise<{ client?: string; tab?: string; video?: string }> }) {
  const { client, tab, video } = await searchParams;
  return (
    <>
      <PageTitle title="Check-ins" sub="Weekly check-ins and lift videos from your clients, oldest first" />
      <CheckInsArea checkIns={CHECK_INS} clients={CLIENTS} videos={LIFT_VIDEOS} initialTab={tab === "videos" || video ? "videos" : "checkins"} initialClientId={client} initialVideoId={video} />
    </>
  );
}
