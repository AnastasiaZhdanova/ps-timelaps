---
name: ps-uxp-plugin-dev
description: How to build and debug the Adobe Photoshop UXP panel plugin (manifest, permissions, panel UI, executeAsModal, dev loop with the UXP Developer Tool, TypeScript build). Use this skill for any work inside packages/plugin, when creating or editing manifest.json, when a Photoshop API call fails or behaves unexpectedly, or when adding panel UI such as start/pause/export controls and settings.
---

# Photoshop UXP plugin development

Use UXP, not CEP (CEP is the legacy path being phased out). Everything below marked
(verify) must be confirmed in the installed Photoshop and noted in
`docs/ADOBE_API_NOTES.md`.

## Shape of the plugin
- Manifest v5, a panel entrypoint, TypeScript compiled to a single bundle (esbuild or
  vite). Keep the build trivial.
- Permissions needed: network access to localhost for the WebSocket, and file system
  access only if the plugin writes to disk (prefer sending data to the companion
  instead) (verify exact manifest keys).
- Panel UI: Spectrum UXP components or plain HTML/CSS. Keep it small: record toggle,
  pause, session status, two toggles (undo, view changes), capture mode (shown only when
  creating a session), export button, connection state, error banner.

## Core API surface (verify names and signatures against the installed version)
- `require('photoshop')`: `app`, `action`, `core`, `imaging`.
- `action.addNotificationListener(events, handler)` for events.
- `core.executeAsModal(fn, { commandName })` is required for many operations and locks
  the UI while it runs. Keep modal scopes very short. Never hold a modal across awaits on
  the network.
- `action.batchPlay(descriptors, options)` for anything the DOM does not expose.
- `imaging.getPixels` / `encodeImageData` for snapshots (details in
  `ps-event-and-view-capture`).

## Rules
1. Reads must not create history entries. If an API forces a document change, find
   another way; never wrap reads in `suspendHistory` as a workaround for dirtying the doc.
2. Every Photoshop call can reject (document closed, modal busy, no document). Wrap in
   try/catch, log with a ring buffer, and degrade without crashing the panel.
3. Debounce and coalesce events. Photoshop can emit bursts; process the latest state.
4. The plugin holds almost no state. Sessions live in the companion so a panel reload
   (which happens often in development) loses nothing.
5. Keep the panel responsive; heavy work belongs in the companion.

## Dev loop
1. UXP Developer Tool: add plugin (point at manifest), Load, Debug (DevTools console).
2. `pnpm --filter plugin dev` watches and rebuilds; use the tool's Reload.
3. Log events and timings to the panel console with a `[ps-tl]` prefix.
4. Test against several documents: small, 4K, 8K, heavy layers, 16-bit, CMYK (color
   conversion for snapshots must not break).

## Testing strategy
Wrap Photoshop access in a thin adapter interface (`PsAdapter`) so the logic that
decides what to do on an event is unit-testable with a fake. Only the adapter is
untested by vitest; cover it with the manual scripts in `docs/MANUAL_TESTS.md`.
