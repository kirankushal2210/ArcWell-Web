"use client";

import { useVideoReviews } from "./hooks";

/** "3 lift videos to review", counting down as feedback is sent in this browser. */
export function VideoTaskTitle({ ids }: { ids: string[] }) {
  const [reviews] = useVideoReviews();
  const n = ids.filter((id) => !reviews[id]?.reviewedAt).length;
  return <>{n ? `${n} lift ${n === 1 ? "video" : "videos"} to review` : "Lift videos all reviewed"}</>;
}
