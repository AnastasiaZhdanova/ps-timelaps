---
name: full-ui-window-capture
description: Design for the fullUI capture mode that records the whole Photoshop window (panels, tools, cursor) and for the screen-crop approach to canvas view motion. Covers Windows capture options (ffmpeg ddagrab or gdigrab, Windows Graphics Capture helper), macOS ScreenCaptureKit plan, frame triggering strategy, DPI and multi-monitor handling, and the undo limitation. Use this skill when implementing or debugging fullUI mode, window capture, viewport calibration, or capture performance.
---

# Full UI window capture

Runs in the companion, not the plugin. Findings from `phase0-spike` S5 pick the option.

## Capture options on Windows (try in this order)
1. **ffmpeg `ddagrab`** (Desktop Duplication, GPU, cheap) cropped to the Photoshop
   window rectangle. Needs the window rect, refreshed when the window moves or resizes.
2. **ffmpeg `gdigrab`** with `title=` or a region. Simple, but may return black for
   GPU-composited content (verify on the Photoshop canvas).
3. **Windows Graphics Capture (WGC)** through a small native helper (Rust
   `windows-capture` crate, or a minimal C# app). Captures a specific window even when
   partly covered, no cursor/overlay surprises. Add only if 1 and 2 fail the spike.
Use one helper abstraction (`WindowCapturer`) so the choice is swappable.

## macOS (later)
ScreenCaptureKit (macOS 12.3+), window-level capture, needs the Screen Recording
permission prompt. Design the abstraction so this drops in; do not implement now.

## Window discovery
Find the Photoshop main window by process name, ignore tool windows, handle multiple
monitors, per-monitor DPI scaling and a minimized or fullscreen window (pause capture and
log a gap marker rather than recording black frames).

## What triggers a frame
Preferred: fixed low rate capture (start at 3 to 5 fps), drop identical frames by hash.
This also records interface interactions (brush picker, color changes), which is the point
of this mode. Raise the rate briefly when the plugin reports activity (`action`, `view`
events) so strokes and view motion look smooth. Alternative if CPU is too high:
event-triggered captures only. The spike decides.

Frames are scaled to the session output size (letterboxed) and stored like canvas frames.

## Canvas view motion by screen crop (Strategy B)
For `canvas` mode with `recordViewChanges = ON` when the view is not readable from the API:
capture the window, crop to the canvas viewport rectangle, store that. The rectangle is
set by a one-time calibration (user drags a box over the viewport, saved per workspace
and per window size). Warn that panels and rulers inside the box would leak in.

## The undo limitation
Screen frames are not tied to history states, so retroactive removal for
`recordUndo = OFF` is only approximate (drop frames inside the time span between an undo
and the state it returned to). Open question in CLAUDE.md: best effort, unsupported or
disabled in this mode. Implement whichever the owner picks and document the behavior in
the panel.

## Privacy
Full UI shows everything in the window, including document names and notifications that
appear inside it. Show a clear "recording the full window" indicator in the panel.

## Tests
Synthetic window with a known pattern: verify crop rect math, DPI scaling, gap markers,
and that capture stops cleanly when the session ends or Photoshop closes.
