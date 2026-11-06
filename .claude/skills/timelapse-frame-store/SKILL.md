---
name: timelapse-frame-store
description: Design of the companion's session storage and timeline, including the on-disk layout, the append-only event log, frame statuses, the recordUndo OFF retroactive-removal algorithm, deduplication, crash recovery and resume across Photoshop restarts. Use this skill when working on packages/companion storage code, timeline logic and its unit tests, session creation, purge, or anything about how frames are ordered, hidden or deleted.
---

# Frame store and timeline

Pure TypeScript, no Photoshop imports, heavily unit-tested. This is the heart of the
project; keep it small and boring.

## On-disk layout (per session)
```
<appdata>/ps-timelapse/sessions/<sessionId>/
  meta.json          # settings (fixed part), document identity, created/updated times
  timeline.jsonl     # append-only event log, one JSON object per line
  frames/000001.jpg  # stored at final video resolution (or canvas-fit), JPEG q~92
```
Frames are stored already scaled to the session's output size, so export is a pure
encode and disk stays within budget (see `procreate-parity-spec`).

## Event log (source of truth)
Events: `frame_added`, `undo`, `redo`, `discard`, `baseline`, `pause`, `resume`,
`settings_changed`. Append with fsync-on-batch; on startup tolerate and truncate a torn
last line. The in-memory timeline is rebuilt by replaying the log, which makes crash
recovery and resume the same code path.

## Frame statuses
Each frame has a stable sequence number (creation order) and a status:
`live` (in video), `undone` (hidden, can come back on redo), `discarded` (file deleted).

## Applying events
- `frame_added(stateId)` → new frame, status `live`.
- `undo(stateIds)` with `recordUndo = true` → add a frame showing the earlier state
  (a normal `frame_added` of kind `undo`). Frames of the undone actions stay `live`.
- `undo` with `recordUndo = false` → add no frame; mark frames of undone state ids
  `undone`.
- `redo(stateIds)` with OFF → mark those frames `live` again (they return to their
  original position, sorted by sequence number). With ON → add a frame.
- `discard(stateIds)` → mark `discarded`, delete files.
- Toggling `recordUndo` applies to future events only. Do not rewrite history.
- Video timeline = frames with status `live`, ordered by sequence number.

## Dedupe
If `skipIdenticalFrames` and the new frame's hash equals the previous live frame's,
record the event but store no file.

## Pause, purge, resume
- Pause: events arriving while paused are ignored, but the plugin's state tracking
  continues so a later resume sees correct undo/redo context. Insert a `baseline` frame
  on resume (the canvas may have changed while paused).
- Purge: delete frames and log after explicit confirmation; there is no recovery.
- Resume: identify the session from document identity (path plus stored id, see the open
  question on rename in CLAUDE.md). On open, add a `baseline` frame; do not pretend the
  history states of the previous run still exist.

## Resize or crop mid-session
Emit a `baseline` and fit the new canvas into the fixed output size (letterbox). Never
change the session's output dimensions.

## Tests to write first
Replay determinism, torn-log recovery, undo OFF then redo, undo OFF then new action
(discard), toggling `recordUndo` mid-stream, dedupe, pause/resume baseline, purge, and
a property test: replaying any prefix of a log never throws and never references a
missing file.
