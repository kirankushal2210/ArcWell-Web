import { CheckInReview } from "@/components/CheckInReview";
import { PageTitle } from "@/components/ui";
import { CHECK_INS, CLIENTS } from "@/lib/data";

export const metadata = { title: "Check-ins — Arcwell" };

/** `?client={id}` opens that client's check-in, e.g. from "Review check-in" on a client profile. */
export default async function CheckInsPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { client } = await searchParams;
  const waiting = CHECK_INS.filter((k) => !k.reviewed).length;
  return (
    <>
      <PageTitle title="Check-ins" sub={waiting ? `${waiting} waiting for your reply, oldest first` : "All caught up"} />
      <CheckInReview checkIns={CHECK_INS} clients={CLIENTS} initialClientId={client} />
    </>
  );
}
