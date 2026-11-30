import { ClientsWorkspace } from "@/components/ClientsWorkspace";
import { CLIENTS, FORMER_CLIENTS, clientsAtScale } from "@/lib/data";

export const metadata = { title: "Clients — Arcwell" };

/** The most rows the scale test will build. */
const MAX_SCALE = 2000;

/** `?scale=500` fills the table with copies of the sample clients to prove it at scale. */
export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ scale?: string }> }) {
  const { scale } = await searchParams;
  const n = Math.min(MAX_SCALE, Number.parseInt(scale ?? "", 10) || 0);
  const clients = n > CLIENTS.length ? clientsAtScale(n) : CLIENTS;
  return <ClientsWorkspace clients={clients} former={FORMER_CLIENTS} scaleTest={clients !== CLIENTS} />;
}
