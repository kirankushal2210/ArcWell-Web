"use client";

import { useEffect, useState } from "react";
import { WIDE_QUERY } from "@/lib/breakpoints";
import { AVAILABILITY_KEY, parseAvailability, type Availability } from "@/lib/booking";
import { VIDEO_REVIEWS_KEY, parseReviews, type VideoReviews } from "@/lib/videos";

/**
 * Whether the wide shell (rail + wide content) is showing; updates when the window crosses the
 * breakpoint. Layout itself switches in CSS so nothing remounts; use this only when script
 * must know, such as choosing how many items to show.
 */
export function useWide(): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(WIDE_QUERY);
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return wide;
}

/** Whether the browser reports a network connection; updates when it changes. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

/** Warns before leaving the page while there are unsaved changes. */
export function useUnsavedGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);
}

/**
 * The coach's call hours: the copy saved in this browser (Settings › Calendar), or the sample
 * hours until one is saved. Updates when another tab saves.
 */
export function useAvailability(fallback: Availability): [Availability, (next: Availability) => void] {
  const [value, setValue] = useState(fallback);
  useEffect(() => {
    const read = (raw: string | null) => setValue(parseAvailability(raw) ?? fallback);
    try {
      read(window.localStorage.getItem(AVAILABILITY_KEY));
    } catch {
      // Without storage the sample hours stand.
    }
    const onStorage = (e: StorageEvent) => e.key === AVAILABILITY_KEY && read(e.newValue);
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const save = (next: Availability) => {
    setValue(next);
    try {
      window.localStorage.setItem(AVAILABILITY_KEY, JSON.stringify(next));
    } catch {
      // The change still holds on this page.
    }
  };
  return [value, save];
}

const REVIEWS_EVENT = "arcwell:video-reviews";

/**
 * The coach's lift-video reviews in this browser (comments and "sent"), standing in for the
 * server. Every screen using it, in this tab or another, sees a change at once, so the rail
 * badge and Today's count drop the moment feedback is sent.
 */
export function useVideoReviews(): [VideoReviews, (next: VideoReviews) => void] {
  const [reviews, setReviews] = useState<VideoReviews>({});
  useEffect(() => {
    const read = () => {
      try {
        setReviews(parseReviews(window.localStorage.getItem(VIDEO_REVIEWS_KEY)));
      } catch {
        // Without storage, reviews last for this visit only.
      }
    };
    read();
    const onStorage = (e: StorageEvent) => e.key === VIDEO_REVIEWS_KEY && read();
    window.addEventListener("storage", onStorage);
    window.addEventListener(REVIEWS_EVENT, read);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(REVIEWS_EVENT, read);
    };
  }, []);
  const save = (next: VideoReviews) => {
    setReviews(next);
    try {
      window.localStorage.setItem(VIDEO_REVIEWS_KEY, JSON.stringify(next));
    } catch {
      // Kept in this tab.
    }
    window.dispatchEvent(new Event(REVIEWS_EVENT));
  };
  return [reviews, save];
}
