import Link from "next/link";
import { cookies } from "next/headers";
import { Avatar, Card, Empty, PageTitle, SectionTitle, Stat, buttonClass } from "@/components/ui";
import { VideoTaskTitle } from "@/components/VideoTaskTitle";
import { Icon, type IconName } from "@/components/icons";
import { GettingStarted } from "@/components/GettingStarted";
import { NewApplications } from "@/components/NewApplications";
import { CHECK_INS, CLIENTS, COACH, LEADS, LIFT_VIDEOS, MESSAGES, PLANS, SALES_CALLS } from "@/lib/data";
import { SETUP_COOKIE, daysUntil, inr, isoLocal, parseSetupState, recentActivity, relativeDay, todayTasks, type TaskKind } from "@/lib/domain";
import { callTasks, withSalesTasks, type SalesTask } from "@/lib/pipeline";

/** How many tasks show before "Show more". */
const FIRST = 8;

const KIND: Record<TaskKind, { icon: IconName; edge: string; chip: string }> = {
  checkin: { icon: "check", edge: "before:bg-brand", chip: "bg-tintBrand text-brandInk" },
  video: { icon: "play", edge: "before:bg-brand", chip: "bg-tintBrand text-brandInk" },
  slipping: { icon: "arrowDown", edge: "before:bg-brand", chip: "bg-tintBrand text-brandInk" },
  message: { icon: "message", edge: "before:bg-recovery", chip: "bg-tintInfo text-recovery" },
  renewal: { icon: "rupee", edge: "before:bg-warning", chip: "bg-tintWarning text-warning" },
  plan: { icon: "list", edge: "before:bg-ink", chip: "bg-surface text-ink" },
  lead: { icon: "users", edge: "before:bg-strong", chip: "bg-surface text-muted" },
};
/** Sales calls booked for today. */
const CALL: { icon: IconName; edge: string; chip: string } = { icon: "clock", edge: "before:bg-recovery", chip: "bg-tintInfo text-recovery" };

/**
 * Today answers one question: what should I do next? Everything that needs the coach is one
 * list, in the order to do it, each with the one button that does it (2026-11-30 redesign).
 */
export default async function TodayPage() {
  const setup = parseSetupState((await cookies()).get(SETUP_COOKIE)?.value);
  // Sales calls today sit just before lead follow-ups (Phase 16).
  const tasks = withSalesTasks(todayTasks({ clients: CLIENTS, checkIns: CHECK_INS, plans: PLANS, leads: LEADS, videos: LIFT_VIDEOS }), callTasks(SALES_CALLS, LEADS, isoLocal(new Date())));
  const waiting = CHECK_INS.filter((k) => !k.reviewed).length;
  const renewing = CLIENTS.filter((c) => {
    const d = daysUntil(c.nextRenewal);
    return d !== null && d >= 0 && d <= 7;
  });
  const renewingInr = renewing.reduce((n, c) => n + (c.feeInr ?? 0), 0);
  const activity = recentActivity(CHECK_INS, MESSAGES, 6);
  const first = COACH.name.split(" ")[0];

  return (
    <>
      <PageTitle
        title={`Hello, ${first}`}
        sub={tasks.length ? `${tasks.length} ${tasks.length === 1 ? "thing needs" : "things need"} you today. Start at the top.` : "Nothing needs you right now."}
      />

      <GettingStarted initial={setup} />
      <NewApplications />

      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <Stat label="To do today" value={String(tasks.length)} sub="in the list below" />
        <Stat label="Check-ins waiting" value={String(waiting)} sub={waiting ? "oldest at the top" : "all replied"} />
        <Stat label="Renewing this week" value={String(renewing.length)} sub={renewingInr ? `${inr(renewingInr)} due` : renewing.length ? "no fees recorded" : "none this week"} />
      </div>

      <div className="mt-2 grid grid-cols-1 gap-x-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="todo-title">
          <SectionTitle>
            <span id="todo-title">Do these now</span>
          </SectionTitle>
          {tasks.length === 0 ? (
            <Empty title="You're all caught up" body="Check-ins, messages, renewals and new clients will appear here as they come in." />
          ) : (
            <>
              <TaskList tasks={tasks.slice(0, FIRST)} firstIsPrimary />
              {tasks.length > FIRST ? (
                <details className="group mt-3">
                  <summary className={`${buttonClass("secondary")} cursor-pointer list-none`}>
                    <span className="group-open:hidden">Show {tasks.length - FIRST} more</span>
                    <span className="hidden group-open:inline">Show fewer</span>
                  </summary>
                  <div className="mt-3">
                    <TaskList tasks={tasks.slice(FIRST)} />
                  </div>
                </details>
              ) : null}
            </>
          )}
        </section>

        <aside aria-labelledby="activity-title">
          <SectionTitle>
            <span id="activity-title">What clients did</span>
          </SectionTitle>
          {activity.length === 0 ? (
            <Empty title="No activity yet" body="Workouts, check-ins and messages from the Arcwell app show up here." />
          ) : (
            <Card className="p-0">
              <ol className="divide-y divide-line">
                {activity.map((a) => (
                  <li key={a.id} className="flex gap-3 px-4 py-3">
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${a.kind === "checkin" ? "bg-tintBrand text-brandInk" : "bg-tintInfo text-recovery"}`} aria-hidden>
                      <Icon name={a.kind === "checkin" ? "check" : "message"} size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-base">
                        <Link href={`/coach/clients/${a.clientId}`} className="font-semibold hover:text-brandInk">
                          {a.clientName}
                        </Link>{" "}
                        <span className="text-muted">{a.text}</span>
                      </p>
                      {a.detail ? <p className="truncate text-sm text-muted">{a.detail}</p> : null}
                      <p className="tnum font-mono text-xs text-muted">{relativeDay(a.at)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}

/** One row per task: who, what, and the button that does it. Only the very first is red. */
function TaskList({ tasks, firstIsPrimary = false }: { tasks: SalesTask[]; firstIsPrimary?: boolean }) {
  return (
    <ul className="space-y-2">
      {tasks.map((t, i) => {
        const k = t.call ? CALL : KIND[t.kind];
        return (
          <li
            key={t.id}
            className={`relative flex flex-wrap items-center gap-3 overflow-hidden rounded-xl border border-line bg-card py-3 pl-5 pr-4 shadow-sm before:absolute before:inset-y-0 before:left-0 before:w-1 sm:flex-nowrap ${k.edge}`}
          >
            <Avatar name={t.name} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-md font-semibold">
                {t.clientId ? (
                  <Link href={`/coach/clients/${t.clientId}`} className="hover:text-brandInk">
                    {t.name}
                  </Link>
                ) : (
                  t.name
                )}
              </p>
              <p className="flex items-center gap-2 text-base">
                <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${k.chip}`}>
                  <Icon name={k.icon} size={12} />
                  {t.videoIds ? <VideoTaskTitle ids={t.videoIds} /> : t.title}
                </span>
                {t.detail ? <span className="truncate text-sm text-muted">{t.detail}</span> : null}
              </p>
            </div>
            <Link href={t.action.href} className={`${buttonClass(firstIsPrimary && i === 0 ? "primary" : "secondary")} w-full sm:w-auto`}>
              {t.action.label}
              <span className="sr-only">: {t.name}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
