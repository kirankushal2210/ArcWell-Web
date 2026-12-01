"use client";

import Link from "next/link";
import { useState } from "react";
import type { Client, Measurement, PhotoSet } from "@/lib/data";
import { TEMPLATE_LABEL, canExportStory, setOnCoachPage, storiesOnCoachPage, type Story } from "@/lib/stories";
import { Avatar, Button, Card, Empty } from "./ui";
import { ConsentBadge } from "./StoryVisuals";
import { StoryBuilder } from "./StoryBuilder";
import { useStories } from "./StoryStore";

/** Business → Stories: every story, the client's answer, and whether it shows on the coach page. */
export function StoryLibrary({
  stories: initial,
  clients,
  measurements,
  photoSets,
  coachName,
  coachHandle,
}: {
  stories: Story[];
  clients: Client[];
  measurements: Record<string, Measurement[]>;
  photoSets: Record<string, PhotoSet[]>;
  coachName: string;
  coachHandle: string;
}) {
  const [stories, save] = useStories(initial);
  const [openId, setOpenId] = useState<string | null>(null);
  const shown = storiesOnCoachPage(stories).length;
  const open = stories.find((s) => s.id === openId);
  const openClient = open ? clients.find((c) => c.id === open.clientId) : undefined;

  if (!stories.length) {
    return <Empty title="No stories yet" body="Open a client who has made progress and choose Make a story. Every figure comes from what they logged in the Arcwell app." />;
  }

  return (
    <div>
      <p className="mb-4 max-w-2xl text-base text-muted">
        A story can be downloaded or shown on your coach page only after the client agrees in the Arcwell app.{" "}
        <span className="text-ink">
          {shown} on <Link href={`/c/${coachHandle}`} className="font-medium text-brandInk underline-offset-2 hover:underline">your coach page</Link>.
        </span>
      </p>
      <Card className="p-0">
        <ul className="divide-y divide-line">
          {stories.map((s) => {
            const c = clients.find((x) => x.id === s.clientId);
            if (!c) return null;
            const first = c.name.split(" ")[0] ?? c.name;
            const granted = canExportStory(s);
            const hintId = `story-${s.id}-hint`;
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
                <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
                  <Avatar name={c.name} />
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold">{c.name}</p>
                    <p className="text-sm text-muted">{TEMPLATE_LABEL[s.template]}</p>
                  </div>
                </div>
                <ConsentBadge consent={s.consent} on={s.consent === "asked" ? s.askedOn : s.answeredOn} />
                <label className={`flex items-center gap-3 ${granted ? "cursor-pointer" : "cursor-not-allowed"}`}>
                  <span className="text-sm">
                    Show on coach page
                    <span id={hintId} className="block text-xs text-muted">
                      {granted ? (s.onCoachPage ? "Shown now" : "Hidden") : `Needs ${first} to agree`}
                    </span>
                  </span>
                  <span className="relative inline-flex shrink-0">
                    <input
                      type="checkbox"
                      checked={s.onCoachPage && granted}
                      disabled={!granted}
                      aria-describedby={hintId}
                      onChange={(e) => save(setOnCoachPage(s, e.target.checked))}
                      className="peer sr-only"
                    />
                    <span className="h-6 w-10 rounded-full bg-raised transition-colors duration-[120ms] ease-quiet peer-checked:bg-ink peer-disabled:opacity-50 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)]" aria-hidden />
                    <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-card shadow-md transition-transform duration-[220ms] ease-quiet peer-checked:translate-x-4" aria-hidden />
                  </span>
                </label>
                <Button variant="secondary" onClick={() => setOpenId(s.id)} aria-label={`Open ${c.name}'s story`}>
                  Open
                </Button>
              </li>
            );
          })}
        </ul>
      </Card>

      {open && openClient ? (
        <StoryBuilder
          key={open.id}
          story={open}
          client={openClient}
          measurements={measurements[openClient.id] ?? []}
          photoSets={photoSets[openClient.id] ?? []}
          coachName={coachName}
          onSave={save}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </div>
  );
}
