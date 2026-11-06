---
name: phase0-spike
description: The mandatory Phase 0 research spike that validates the risky assumptions of the Photoshop timelapse project (history events, undo detection, pixel snapshot speed, view zoom/rotate/pan access, localhost bridge, window capture, encoding) and produces a go/no-go report. Use this skill before writing any production code, and again whenever an Adobe API assumption turns out to be wrong.
---

# Phase 0 spike

Goal: replace guesses with measurements. Throwaway prototypes are fine, put them in
`spike/`. Output is `docs/SPIKE_REPORT.md`, `docs/ADOBE_API_NOTES.md` and
`docs/DECISIONS.md`. Do not start Phase 1 without the owner's "go".

Prerequisites to check first and tell the owner what to install: Photoshop version,
Node LTS, pnpm, Adobe UXP Developer Tool, ffmpeg on PATH, Alchemist plugin (a community
tool that shows Photoshop event and action descriptors, useful for S1 and S3).

## Experiments (each: method, pass criteria, fallback)

**S1 Events and undo detection.** Log every notification while: brush stroke, eraser,
fill, gradient, paste, free transform, filter, layer add/delete/reorder, undo, redo,
open/close/save document, canvas resize. Find which event fires per action, what the
payload holds, and how to tell undo from redo from a new action (compare the active
history state against `document.historyStates` position and ids (verify)).
Pass: every action class is observable without polling. Fallback: low-rate poll of the
active history state.

**S2 Snapshot performance.** `imaging.getPixels` with a target size on 2K, 4K and 8K
documents, single layer and heavily layered, measured while painting. Check whether it
needs `executeAsModal`, whether it blocks painting, and cost of JPEG-encoding in plugin
vs sending raw pixels. Pass: p95 <= 120 ms at 4K to 1080p, no visible stroke lag.
Fallback: lower snapshot rate with coalescing, or snapshot only on pen-up/idle.

**S3 View state.** Can zoom, rotation and scroll offset be read (document or view
properties through `batchPlay` get, and is the canvas rotate state exposed) (verify)?
Is there an event, or must it be polled, and at what latency? Decide between:
- Strategy A: render the view ourselves from document pixels plus view parameters.
- Strategy B: crop the canvas viewport out of a window capture (needs a one-time
  calibration of the viewport rectangle).
Record which view parameters are actually readable. If none, B is the only option.

**S4 Bridge.** UXP WebSocket to localhost: manifest network permission format (verify),
binary frame throughput in MB/s, reconnect behavior, how the plugin finds or launches the
companion (can UXP launch an executable? (verify)).

**S5 Window capture (Windows).** Try ffmpeg `ddagrab` / `gdigrab` against the Photoshop
window and a screen region; try Windows Graphics Capture through a tiny helper. Check:
does the GPU-rendered canvas appear (not black), DPI scaling, multi-monitor, window
minimized/occluded/moved, CPU use over 10 minutes. See `full-ui-window-capture`.

**S6 Encode.** Encode 5,000 stored 1080p JPEG frames and 1,000 4K frames with the presets
in `video-export-ffmpeg`. Report time, size, hardware encoder availability.

## Report format (docs/SPIKE_REPORT.md)
For each S1..S6: what was tried, numbers, verdict (PASS / PASS with fallback / FAIL),
and the chosen approach. End with: go/no-go, recommended architecture changes, answers
or proposals for the open questions in CLAUDE.md, and a revised Phase 1 plan.
Present it to the owner briefly, then wait.
