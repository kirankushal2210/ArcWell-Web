import Link from "next/link";
import { notFound } from "next/navigation";
import { AiDraft } from "@/components/AiDraft";
import { IntakeGate } from "@/components/IntakeGate";
import { Icon } from "@/components/icons";
import { COACH, FOODS, LIBRARY, PLANS, findClient, findIntake } from "@/lib/data";
import { DRAFT_RULES_VERSION, draftNextBlock, validateDraft, type DraftRecord } from "@/lib/domain";
import { intakeRedFlags, latestVersion } from "@/lib/intake";
import { currentWeek } from "@/lib/blocks";

export const metadata = { title: "AI draft — Arcwell" };

/** Sample monthly usage until drafts are counted on the server. */
const AI_USAGE = { used: 3, cap: 20 };

export default async function AiDraftPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const client = findClient(id);
  if (!client) notFound();
  const plan = PLANS.find((p) => p.clientId === id);
  const days = plan ? currentWeek(plan) : [];
  const intake = findIntake(client.id);
  const latest = latestVersion(intake);
  const lines = draftNextBlock(days, LIBRARY);
  const checks = validateDraft(lines, days, LIBRARY, { answers: latest?.answers ?? null, foods: FOODS });
  const flags = latest ? intakeRedFlags(latest.answers) : [];
  const first = client.name.split(" ")[0] ?? client.name;
  // Drafted by the rules on this page for now: no model is called, so nothing is spent.
  const record: DraftRecord = { model: null, promptVersion: DRAFT_RULES_VERSION, createdAt: new Date().toISOString(), costInr: null };

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-4">
        <Link href={`/coach/clients/${client.id}`} className="inline-flex items-center gap-1 text-base text-muted hover:text-brandInk">
          <Icon name="chevron" size={14} className="rotate-180" /> {client.name}
        </Link>
      </nav>
      <h1 className="mb-1 text-3xl font-semibold tracking-[-0.03em]">AI draft</h1>
      <p className="mb-6 text-md text-muted">A proposed next phase for {client.name}. You approve every line.</p>
      <IntakeGate clientId={client.id} firstName={first} flags={flags} clearance={intake?.clearance ?? null} answersFrom={latest?.submittedOn}>
        {days.length === 0 ? (
          <p className="rounded-xl border border-line bg-card p-6 text-base text-muted">
            {first} has no plan yet. Build a first week on the Plans screen; drafts build on the current plan.
          </p>
        ) : (
          <AiDraft clientId={client.id} clientName={client.name} lines={lines} checks={checks} elite={COACH.plan === "Elite"} used={AI_USAGE.used} cap={AI_USAGE.cap} record={record} />
        )}
      </IntakeGate>
    </>
  );
}
