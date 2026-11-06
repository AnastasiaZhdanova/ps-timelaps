---
name: ps-event-and-view-capture
description: How the plugin detects document actions, tells undo from redo from new actions, takes downscaled pixel snapshots of the canvas, and tracks canvas view changes (zoom, rotation, pan). Use this skill when implementing or debugging frame triggers, history state tracking, snapshot capture and coalescing, the recordUndo and recordViewChanges toggles on the plugin side, or view motion sampling.
---

# Event, snapshot and view capture

Everything marked (verify) is unconfirmed until `phase0-spike` has tested it.

## Action detection
- Subscribe to Photoshop notifications and to history state changes. Brush strokes,
  fills, transforms, filters and layer operations each create a history state; that is
  our natural "action = frame" unit. Use Alchemist to discover event names and payloads.
- Track `(documentId, activeHistoryStateId, position in historyStates)` (verify that
  state ids exist and are stable).

### Classifying a change
Compare against the last known position:
- unseen state id, position advanced → `action` (new frame)
- known state id, position moved earlier → `undo`
- known state id, position moved later → `redo`
- unseen state id after an undo → `action` that discards the redo branch
  (emit a `discard` for the abandoned states)
Photoshop's history is capped (default 50 states) and old states fall off; never depend
on old states still existing. The frame store keeps its own record keyed by our ids.
Edge cases to handle: non-linear history (assume off, detect and warn), document
switch, document close without saving, revert/open-from-disk (starts a new baseline
keyframe), canvas size change (emit `resize` keyframe).

## Message to the companion
Emit semantic events, not raw Photoshop noise:
`{ type: 'action' | 'undo' | 'redo' | 'discard' | 'baseline' | 'resize', stateId, docId, t }`
plus a snapshot payload for events that need a frame. The companion applies the
`recordUndo` logic (see `timelapse-frame-store`); the plugin always reports truthfully.

## Snapshots
- `imaging.getPixels` with a `targetSize` so Photoshop downscales for us (verify
  options: composite vs layer, color space, bounds).
- Convert to sRGB 8-bit for the video regardless of document mode (16-bit, CMYK, Lab).
- Ship either raw RGB or a JPEG from `encodeImageData`; the spike decides by measurement.
- **Coalescing:** one capture in flight at a time. While busy, remember only the newest
  pending state. Frames for intermediate states may be skipped under load; log how many
  (`droppedUnderLoad`) so we can see if it ever matters.
- Hash the downscaled pixels (fast non-crypto hash) and skip identical frames when
  `skipIdenticalFrames` is on.
- Never modify the document to get a snapshot (no hiding layers, no flattening).

## View changes (zoom, rotate, pan)
Phase 2. Depends on spike S3 (verify what is readable).
- Poll view parameters at `viewMotionSampleHz` only while a change is detected, with a
  cheap idle check at ~4 Hz otherwise. Stop sampling after ~300 ms of stillness.
- Emit `{ type: 'view', zoom, rotation, offset, t }`. Do not capture pixels on every
  sample in Strategy A; the companion renders each view frame from the latest document
  snapshot plus the view transform.
- Strategy B (screen crop) lives in `full-ui-window-capture`.
- `recordViewChanges = false`: report nothing, the video shows the artwork fit to frame.

## Failure behavior
If a snapshot fails, send an `error` event and keep going. Three consecutive failures:
show a banner in the panel, keep the session open, do not crash Photoshop's panel.
