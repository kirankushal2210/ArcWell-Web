import { Inbox } from "@/components/Inbox";
import { PageTitle } from "@/components/ui";
import { CLIENTS, MESSAGES } from "@/lib/data";

/** `?client={id}` opens that client's conversation, e.g. from "Message" on a client profile. */
export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { client } = await searchParams;
  return (
    <>
      <PageTitle title="Messages" sub="One inbox for every client conversation" />
      <Inbox messages={MESSAGES} clients={CLIENTS} initialClientId={client} />
    </>
  );
}
