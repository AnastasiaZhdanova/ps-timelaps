---
name: plugin-companion-bridge
description: The localhost WebSocket protocol between the Photoshop UXP plugin and the companion app, including message types, binary frame transport, versioning, discovery and launch of the companion, reconnect behavior, backpressure and security (localhost binding and a session token). Use this skill when changing anything in packages/shared protocol types, the WebSocket server or client, or when the plugin and companion disagree or disconnect.
---

# Plugin and companion bridge

## Transport
WebSocket on `127.0.0.1` only (never `0.0.0.0`). Port from a fixed default with a
fallback range; the companion writes the active port and a random session token to a
well-known file, the plugin reads it (or the user pastes it once, decided in spike S4).
Reject connections without the token. No remote access, ever.

## Message framing
- Control messages: JSON text frames `{ v: 1, id, type, ... }`.
- Frame payloads: binary frames with a small header (type byte, JSON header length,
  JSON header, then pixel bytes) so images avoid base64 overhead. Spike S4 decides raw
  RGB vs JPEG payloads.
- Every request has an `id`; responses `{ id, ok, error? }`.
- Types live in `packages/shared` and are the single source of truth for both sides.
  Validate incoming messages at runtime (zod or similar); never trust either side.

## Message catalogue (start here, evolve in packages/shared)
Plugin → companion: `hello`, `session.create`, `session.open`, `session.settings`,
`event.action`, `event.undo`, `event.redo`, `event.discard`, `event.baseline`,
`event.resize`, `event.view`, `frame.snapshot`, `pause`, `resume`, `purge`,
`export.start`, `export.cancel`.
Companion → plugin: `hello.ack`, `session.state`, `export.progress`, `export.done`,
`warning`, `error`.
Version the protocol (`v`); on mismatch show "update the companion/plugin" in the panel.

## Lifecycle
- The companion is a small background app (tray icon) started at login, or launched on
  demand if UXP can launch it (spike S4). The panel shows a clear state: connected,
  connecting, companion not found (with a "how to start" hint).
- On disconnect the plugin buffers only a tiny amount (latest state), then reconnects
  with backoff. The companion keeps recording what it can (e.g. window capture) and marks
  a gap on the timeline.
- Companion closing while Photoshop runs: finalize the log cleanly.

## Backpressure
Frame snapshots are the heavy messages. The plugin keeps at most one snapshot in flight
(see coalescing in `ps-event-and-view-capture`); the companion acknowledges each one.
No unbounded queues on either side.

## Tests
Protocol round-trip tests, version mismatch, bad token, truncated binary frame, reconnect
mid-export, 10,000 small events burst without memory growth.
