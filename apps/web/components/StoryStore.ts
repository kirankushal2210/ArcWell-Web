"use client";

import { useCallback, useEffect, useState } from "react";
import { STORIES_KEY, mergeStories, parseStories, upsertStory, type Story } from "@/lib/stories";

const read = (): Story[] => {
  try {
    return parseStories(window.localStorage.getItem(STORIES_KEY));
  } catch {
    return [];
  }
};

/**
 * Stories with this browser's edits on top. Until the backend stores them, a change made on a
 * client's profile shows in Business → Stories and on the coach page in the same browser.
 */
export function useStories(initial: Story[]) {
  const [stories, setStories] = useState(initial);
  useEffect(() => {
    setStories(mergeStories(initial, read()));
    const onStorage = (e: StorageEvent) => e.key === STORIES_KEY && setStories(mergeStories(initial, parseStories(e.newValue)));
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [initial]);

  const save = useCallback((story: Story) => {
    setStories((list) => upsertStory(list, story));
    try {
      window.localStorage.setItem(STORIES_KEY, JSON.stringify(upsertStory(read(), story)));
    } catch {
      // Without storage the change lasts until the page closes.
    }
  }, []);

  return [stories, save] as const;
}

/** Only the saved edits, for the public page to hide a story the moment it is switched off. */
export function useSavedStories(): Story[] {
  const [saved, setSaved] = useState<Story[]>([]);
  useEffect(() => {
    setSaved(read());
    const onStorage = (e: StorageEvent) => e.key === STORIES_KEY && setSaved(parseStories(e.newValue));
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return saved;
}
