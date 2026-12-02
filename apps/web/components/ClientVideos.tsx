"use client";

import Link from "next/link";
import type { LiftVideo } from "@/lib/data";
import { clipTime, plannedVsLogged, sentAgo, withReview } from "@/lib/videos";
import { Card } from "./ui";
import { useVideoReviews } from "./hooks";

/** A client's lift videos on their profile, newest first, each opening its review. */
export function ClientVideos({ videos, first }: { videos: LiftVideo[]; first: string }) {
  const [reviews] = useVideoReviews();
  const list = videos.map((v) => withReview(v, reviews)).sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  return (
    <Card className="p-0">
      <div className="flex items-baseline justify-between gap-3 border-b border-line px-5 py-3">
        <h2 className="text-md font-semibold">Lift videos</h2>
        <span className="text-sm text-muted">Filmed in the Arcwell app</span>
      </div>
      {list.length === 0 ? (
        <p className="px-5 py-4 text-base text-muted">{first} hasn&apos;t sent a lift video yet. They can film any set from the workout screen in the app.</p>
      ) : (
        <ul className="divide-y divide-line">
          {list.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block text-base font-medium">
                  {v.exercise}, set {v.setNo}
                </span>
                <span className="tnum block font-mono text-xs text-muted">
                  logged {plannedVsLogged(v).logged} · {clipTime(v.seconds)} · {sentAgo(v.sentAt).toLowerCase()}
                  {v.comments.length ? ` · ${v.comments.length} ${v.comments.length === 1 ? "comment" : "comments"}` : ""}
                </span>
              </span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${v.reviewed ? "bg-tintSuccess text-success" : "bg-tintBrand text-brandInk"}`}>{v.reviewed ? "Reviewed" : "To review"}</span>
              <Link href={`/coach/check-ins?tab=videos&video=${v.id}`} className="text-sm font-medium text-brandInk hover:underline">
                {v.reviewed ? "Open" : "Review"}
                <span className="sr-only">
                  {" "}
                  {v.exercise}, set {v.setNo}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
