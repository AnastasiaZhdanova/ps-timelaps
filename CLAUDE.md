# PS Timelapse — Procreate-style drawing timelapse for Adobe Photoshop

## Goal
A Photoshop plugin plus a small local companion app that records a timelapse of the
drawing process and exports it as a video, behaving like Procreate's Time-lapse.
Windows first. macOS is a nice-to-have: never design it out, but never block on it.

## Who you are working with
The owner is an experienced iOS/Swift developer and digital artist, new to Photoshop
UXP and Node tooling. Be concrete, direct and brief; explain UXP-specific concepts in a
sentence when first used. **Everything about this project is in English: conversation
with the owner, code, comments, commit messages and docs.**

## Non-negotiable requirements
1. Every document action becomes a frame (Procreate model). Playback is constant-rate
   (default 30 fps), not real time. See skill `procreate-parity-spec`.
2. Undo recording is a toggle (`recordUndo`, default ON). With it OFF, undone actions
   vanish from the video as if they never happened (retroactive removal, redo restores).
3. Canvas view changes (zoom / rotate / pan) are recorded; toggle `recordViewChanges`,
   default ON.
4. Two capture modes, chosen when a session is created: `canvas` (artwork only) and
   `fullUI` (the whole Photoshop window, panels included).
5. Export is **Full length only**. A "30 seconds" mode is explicitly OUT of scope.
6. Resolution, quality and codec are fixed per session (like Procreate); playback fps is
   chosen at export.
7. The plugin must never slow down drawing, never modify the user's document, and never
   add entries to Photoshop's history.
8. Crash-safe and resumable: closing Photoshop mid-session loses nothing; reopening the
   same document continues the session.
9. 100% local. No telemetry, no network except localhost.

## Architecture (default, confirm in Phase 0)
```
Photoshop
 └─ UXP panel plugin (TypeScript)         events, pixel snapshots, UI
        │  WebSocket, localhost only
        ▼
 Companion app (Node + TypeScript)         frame store, timeline, ffmpeg, window capture
        │
        ├─ ffmpeg (encode; maybe capture)
        └─ optional native capture helper (only if ffmpeg capture is insufficient)
```
Monorepo (pnpm): `packages/plugin`, `packages/companion`, `packages/shared`
(protocol types + settings schema), `docs/`.

## Skills (in .claude/skills, load the one that matches the task)
| Skill | Use for |
|---|---|
| procreate-parity-spec | What to record, settings, acceptance checklist. Read first. |
| phase0-spike | The mandatory research spike and go/no-go report. |
| ps-uxp-plugin-dev | UXP manifest, panel UI, executeAsModal, dev loop. |
| ps-event-and-view-capture | History events, undo/redo detection, pixel snapshots, view state. |
| timelapse-frame-store | Session folder, append-only timeline, undo-off logic, resume. |
| video-export-ffmpeg | Encoding, resolution tiers, codecs, hardware encoders. |
| full-ui-window-capture | Full-UI mode: capturing the Photoshop window. |
| plugin-companion-bridge | WebSocket protocol, discovery, lifecycle, backpressure. |
| packaging-release | .ccx, companion installer, ffmpeg licensing, signing. |

## Working agreements
- **Phases with gates.** Phase 0 spike → Phase 1 MVP → Phase 2 view motion + Full UI →
  Phase 3 polish. Stop at each gate, summarize briefly, wait for the owner's "go".
- **Do not trust memory for Adobe APIs.** Anything marked "(verify)" in a skill is a
  hypothesis. Test it in a real Photoshop and record the result in
  `docs/ADOBE_API_NOTES.md` (API, Photoshop version, observed behavior, date).
- Log every architectural choice in `docs/DECISIONS.md` (decision, alternatives, why).
- Keep logic that needs no Photoshop (timeline, undo filter, settings, manifest) in pure
  TypeScript modules with unit tests (vitest). Mock the Photoshop API at the edge.
- TypeScript strict mode. Small commits, imperative messages. Ask before adding a heavy
  or license-restricted dependency.
- Performance budgets live in `procreate-parity-spec`. If a change risks them, measure.
- When a requirement can't be met as written, say so plainly and propose options;
  don't silently degrade.

## Open questions to raise with the owner (don't decide alone)
- `recordUndo = OFF` in `fullUI` mode: screen frames can't be cleanly removed. Best
  effort, unsupported, or disabled?
- Private layers (hidden from video) need our own compositing. Worth it?
- Session identity when a PSD is renamed / "Save As": how to keep the session attached.
- Can `captureMode` change mid-session, or only at creation?

## Definition of done (any phase)
Tests pass, `docs/PARITY_CHECKLIST.md` updated, manual test notes added, no regression
in drawing latency, DECISIONS/ADOBE_API_NOTES updated.
