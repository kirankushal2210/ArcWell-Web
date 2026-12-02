# Phase 25: Client lift videos

> Agreed 2026-12-02 after studying Tonnage. Frontend only. Sample clips are made locally (ffmpeg)
> and labelled as samples. Real uploads come from the Arcwell app in the backend phase.
> **Status (2026-12-02):** built and checked in a browser on the production build; see [`docs/status.md`](../status.md).

**Delivers:** clients film a set in the Arcwell app; the coach reviews it here, comments at exact
moments, draws on the frame, compares with an earlier clip, and sends the feedback.

## 1. Why

Form is where online coaching loses to in-person coaching. Today clients send videos on WhatsApp,
the coach replies "elbows in" with no timestamp, and nothing is kept against the exercise.
Tonnage's timestamped video feedback is one of the features its coaches value most.

## 2. What

- **Where:**
  - Check-ins gains a second tab, "Lift videos", with a count of clips that need review.
  - The client profile's Workouts tab lists that client's clips.
  - Today's "Do these now" includes "N lift videos to review".
  - The rail badge on Check-ins counts them as well.
- **Queue:** each clip shows:
  - the client, the exercise and the set as prescribed vs as logged ("Set 3 · planned 5 @ 100 kg
    RPE 8 · logged 5 @ 100 kg RPE 9")
  - when it was sent, its length, and its status (To review / Reviewed)
  - Filters: To review, Reviewed, All.
- **Review:**
  - **Player:** play and pause, speeds 0.25× / 0.5× / 1×, frame step with , and ., and J/K/L
    for back, pause and forward.
  - **Timeline:** comment markers you can click to jump.
  - **Comments:** "Comment at 0:03.4" pins the note to the current moment. Each comment can
    carry a drawing on the frame (pen, line, circle) in the brand colour, shown when the video
    reaches that moment.
  - **Quick replies** for common cues, which the coach can edit.
  - **Compare:** a side-by-side with an earlier clip of the same exercise from this client,
    played together or separately.
  - **Send feedback:** marks it reviewed. Copy says it "shows on this set in {name}'s Arcwell
    app". Undo is allowed until the coach leaves the clip.
- **States:**
  - the queue is empty
  - a clip fails to load (a message and retry)
  - the coach is offline (comments are kept and the send is queued)
  - the browser can't play the format
- **Built as:** J and L jump one second. Today shows one "N lift videos to review" task, second in the list. Every client-profile tab can be opened by address (`?tab=workouts`).
- **Accessibility:**
  - every control has a name
  - comments are a list with their times
  - drawings get a text alternative ("Drawing: line at the knees")
  - keyboard shortcuts are listed on "?"

## 3. Done when

- [x] Sample clips play; the queue shows prescribed vs logged, the filters and the counts.
- [x] Speeds, frame step and J/K/L work; markers jump to their moment.
- [x] Comments pin to the exact time; drawings show at their moment and can be removed.
- [x] Compare plays two clips side by side.
- [x] Send feedback marks the clip reviewed; Undo works; the counts on Today, the rail and the tab update.
- [x] The profile Workouts tab lists the client's clips.
- [x] The empty, error, offline and unsupported-format states are shown.
- [x] Every control has a name in the accessibility audit; tsc, build and the browser test pass.
