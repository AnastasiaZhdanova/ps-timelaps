---
name: procreate-parity-spec
description: Product specification for the Photoshop timelapse recorder, a feature-by-feature mapping of Procreate's Time-lapse to this project, with the owner's overrides, settings schema, performance budgets and acceptance checklist. Use this skill at the start of any task, whenever deciding what to record, how undo, zoom, rotate or pan should behave, what settings exist, or whether a behavior matches Procreate.
---

# Procreate parity spec

Procreate facts below come from its official handbook. Owner decisions override them.

## Feature map
| Feature | Procreate | Our decision | Phase |
|---|---|---|---|
| Auto-record | On by default for every canvas | `autoRecord` setting, default ON, per document | 1 |
| Frame model | Every action = one frame | Same: one frame per document action | 1 |
| Undo | Not recorded | **Toggle `recordUndo`, default ON** | 1 |
| Zoom/rotate/pan | (owner states they are recorded) | **Recorded; toggle `recordViewChanges`, default ON** | 2 |
| Resolution | 1080p default, up to 4K, fixed at canvas creation | Tiers 1080p / 1440p / 4K, fixed per session | 1 |
| Quality | Good (default) and higher | `good` / `high` / `max` mapped to encoder presets | 1 |
| HEVC | Optional | Option, Phase 3 | 3 |
| Pause | Toggle; offer purge or keep | Same; purge needs explicit confirmation, irreversible | 1 |
| Global disable | Setting | `autoRecord = false` globally | 1 |
| Private layers | Hidden in video | Phase 3, needs own compositing, ask owner | 3 |
| Replay | In-app loop at 30 fps | Not in v1; stretch in Phase 3 | 3 |
| Export Full length | Variable-length fast video | Yes, fps chosen at export (default 30) | 1 |
| Export 30 seconds | Condensed | **OUT OF SCOPE (owner)** | never |
| Capture mode | Canvas only | **`canvas` or `fullUI`, chosen at session creation** | 1 / 2 |
| Persistence | Recording lives inside the document | Session store keyed by document identity, survives restarts | 1 |

## Granularity note
Procreate's documented model is one frame per action. In `canvas` mode a brush stroke
therefore appears when it completes. Intra-stroke animation is out of scope for
`canvas` mode (it comes for free in `fullUI`). Do not invent mid-stroke polling.

## Settings schema (lives in packages/shared)
```ts
interface SessionSettings {            // fixed when the session is created
  captureMode: 'canvas' | 'fullUI';
  resolution: '1080p' | '1440p' | '4k';   // see video-export-ffmpeg for dimensions
  quality: 'good' | 'high' | 'max';
  codec: 'h264' | 'hevc';
}
interface RuntimeSettings {            // changeable any time
  recording: boolean;                  // pause toggle
  recordUndo: boolean;                 // default true
  recordViewChanges: boolean;          // default true
  skipIdenticalFrames: boolean;        // default true (pixel-hash dedupe)
  viewMotionSampleHz: number;          // default 15, only while the view is changing
}
interface ExportSettings {
  playbackFps: number;                 // default 30
  outputPath: string;
  holdLastFrameSeconds: number;        // default 2
}
```

## Undo semantics (the subtle part)
- `recordUndo = true`: any change of the active history state, including going back to
  an earlier state, yields a frame, so the video shows a stroke disappearing; redo
  shows it returning.
- `recordUndo = false`: undo/redo steps emit no frame, and frames of undone actions are
  removed from the timeline retroactively. Redo restores them in their original place.
  A new action after undo discards the redo branch and deletes those frames for good.
  Implementation details are in `timelapse-frame-store`.

## Performance budgets
- Drawing latency unchanged to the eye. No modal dialogs or progress bars while painting.
- Snapshot p95 <= 120 ms for a 4K document at 1080p target. If a capture is still running,
  coalesce: keep only the latest pending state, never queue unboundedly.
- Companion idle CPU < 2 %, memory < 500 MB for a 5,000-frame session.
- Disk at 1080p: budget <= 400 KB average per stored frame.

## Acceptance checklist (copy to docs/PARITY_CHECKLIST.md and tick as built)
- [ ] Brush stroke, eraser, fill, gradient, paste, transform, filter, layer ops produce frames
- [ ] Undo/redo with `recordUndo` ON shows the change; OFF removes it, redo restores it
- [ ] New action after undo (OFF) permanently removes the discarded frames
- [ ] Zoom, rotate, pan appear in the video when `recordViewChanges` is ON, absent when OFF
- [ ] `canvas` mode shows no UI; `fullUI` shows the Photoshop window
- [ ] Pause/resume; purge asks confirmation; purged data cannot be recovered
- [ ] Kill Photoshop mid-session, reopen the document, recording continues, nothing lost
- [ ] Export Full length at 1080p and 4K, H.264 plays in common players
- [ ] Export fps is user-chosen; last-frame hold works
- [ ] Canvas resize or crop mid-session does not corrupt the video
- [ ] Drawing feels unchanged with recording ON (subjective test plus timing log)
- [ ] User's PSD is byte-identical after a recorded session (no history pollution)
