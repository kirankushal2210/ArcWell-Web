import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { GST_RATE, TIERS } from "@/lib/data";
import { BILLING_PERIODS, inr, periodPrice, refundRule, withGst } from "@/lib/domain";

export const metadata = {
  title: "Refund policy — Arcwell",
  description: "When an Arcwell plan can be refunded, and how much comes back.",
};

/**
 * Public refund policy for coaches' Arcwell plans (Phase 20D). The windows are the owner's
 * decision of 2026-12-01. The wording is a draft for the owner to review before launch; the
 * processing time is left out until the owner states it, so nothing here is invented.
 */
export default function RefundsPage() {
  const coach = TIERS.find((t) => t.id === "coach");
  const example = coach ? withGst(periodPrice(coach, "halfYearly"), GST_RATE) : null;
  return (
    <main className="min-h-screen bg-bg px-4 py-10 sm:py-16">
      <article className="mx-auto max-w-2xl">
        <Link href="/" className="inline-flex items-center gap-2.5">
          <BrandMark size={28} />
          <span className="text-lg font-semibold">Arcwell</span>
        </Link>
        <h1 className="mt-8 text-3xl font-semibold tracking-[-0.03em]">Refund policy</h1>
        <p className="mt-2 text-md text-muted">For coaches paying for an Arcwell plan. It depends on how often you pay.</p>

        <div className="mt-8 overflow-hidden rounded-xl border border-line bg-card shadow-sm">
          <table className="w-full text-base">
            <caption className="sr-only">Refund window by billing period</caption>
            <thead className="border-b border-line bg-surface text-left text-sm text-muted">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">
                  You pay
                </th>
                <th scope="col" className="px-4 py-2.5 font-medium">
                  Refund
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {BILLING_PERIODS.map((p) => (
                <tr key={p.key} className="align-top">
                  <th scope="row" className="w-40 px-4 py-3 text-left font-medium">
                    {p.label}
                  </th>
                  <td className="px-4 py-3 text-muted">{refundRule(p.key)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2 className="mt-10 text-xl font-semibold">How much comes back</h2>
        <p className="mt-2 text-base leading-7">
          Inside the window you get back the plan price. The {Math.round(GST_RATE * 100)}% GST on the invoice is not refunded.
          {example && coach ? (
            <>
              {" "}
              For example, the {coach.name} plan paid half-yearly costs <span className="tnum font-mono">{inr(example.total)}</span> including GST; a refund inside 7 days returns{" "}
              <span className="tnum font-mono">{inr(example.amount)}</span>.
            </>
          ) : null}
        </p>

        <h2 className="mt-8 text-xl font-semibold">Counting the days</h2>
        <p className="mt-2 text-base leading-7">The window starts on the day you pay, shown on your GST invoice. A renewal starts a new window for that payment.</p>

        <h2 className="mt-8 text-xl font-semibold">Monthly plans</h2>
        <p className="mt-2 text-base leading-7">
          Monthly plans are not refunded. You can cancel any time from Plan and billing, and you keep everything until the end of the month you paid for.
        </p>

        <h2 className="mt-8 text-xl font-semibold">Asking for a refund</h2>
        <p className="mt-2 text-base leading-7">Open Plan and billing in your workspace, pick the invoice, and ask for a refund there. It goes back to the way you paid.</p>

        <p className="mt-10 border-t border-line pt-4 text-sm text-muted">
          Your clients pay you directly for coaching; this policy covers only your Arcwell plan.
        </p>
      </article>
    </main>
  );
}
