"use client";

import { useState } from "react";
import type { CheckIn, Client, LiftVideo } from "@/lib/data";
import { toReviewCount } from "@/lib/videos";
import { CheckInReview } from "./CheckInReview";
import { LiftVideos } from "./LiftVideos";
import { Tabs } from "./controls";
import { useVideoReviews } from "./hooks";

type Tab = "checkins" | "videos";

/** Check-ins has two parts: weekly check-ins, and lift videos clients filmed in the app. */
export function CheckInsArea({
  checkIns,
  clients,
  videos,
  initialTab,
  initialClientId,
  initialVideoId,
}: {
  checkIns: CheckIn[];
  clients: Client[];
  videos: LiftVideo[];
  initialTab: Tab;
  initialClientId?: string;
  initialVideoId?: string;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [reviews] = useVideoReviews();
  return (
    <>
      <Tabs<Tab>
        label="Check-ins"
        value={tab}
        onChange={(t) => {
          setTab(t);
          // Keep the address in step so a refresh or a shared link opens the same tab.
          window.history.replaceState(null, "", t === "videos" ? "?tab=videos" : window.location.pathname);
        }}
        options={[
          { key: "checkins", label: "Weekly check-ins", count: checkIns.filter((k) => !k.reviewed).length },
          { key: "videos", label: "Lift videos", count: toReviewCount(videos, reviews) },
        ]}
      />
      <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "checkins" ? <CheckInReview checkIns={checkIns} clients={clients} initialClientId={initialClientId} /> : <LiftVideos videos={videos} initialId={initialVideoId} />}
      </div>
    </>
  );
}
