---
name: packaging-release
description: How to package and distribute the Photoshop timelapse tool, covering the UXP plugin as a .ccx, the companion installer for Windows (and later macOS), bundling ffmpeg and its licensing consequences, autostart, code signing, versioning and update checks. Use this skill in Phase 3, when preparing a build for the owner to install, or when deciding what ships with the app.
---

# Packaging and release

## UXP plugin
- Package from the UXP Developer Tool (Package) to a `.ccx`. For personal use, double
  clicking the `.ccx` installs it through Creative Cloud (verify current behavior and the
  minimum Photoshop version in `docs/ADOBE_API_NOTES.md`).
- Public distribution would go through the Adobe Developer Distribution / Exchange
  process; out of scope unless the owner asks.
- Keep the manifest `version` in sync with the companion; the protocol version check
  catches drift.

## Companion
- Windows first: an installer (Inno Setup or NSIS), per-user install, no admin rights
  needed, optional "start at login", Start Menu entry, clean uninstall that asks before
  deleting recorded sessions.
- Ship as a single self-contained executable if possible (Node single executable
  application or a bundler such as pkg-style tooling; choose in Phase 3 and record the
  choice in DECISIONS.md).
- Sessions and logs live under the user's app data directory; show the path in the UI and
  provide "reveal in Explorer".
- macOS later: universal build, notarization, ScreenCaptureKit permission flow.

## ffmpeg
- `libx264` and `libx265` are GPL. Bundling a GPL ffmpeg in a distributed app obliges GPL
  compliance for that distribution (source offer and license text). Options: (a) use it
  only privately, (b) ship an LGPL ffmpeg build with hardware encoders only, (c) ask the
  user to supply ffmpeg, (d) comply with the GPL. Present the tradeoff to the owner
  before any distribution; do not decide silently.
- Pin the exact ffmpeg build and record its checksum and source in the repo docs.

## Signing and trust
Windows code signing is optional for personal use (SmartScreen will warn). Mention it,
don't buy anything. Never auto-update silently; an update check that only notifies is
enough.

## Release checklist
Version bump, changelog, clean-machine install test (no Node, no ffmpeg), Photoshop
version matrix test, 30-minute recording soak test, export test at 1080p and 4K, PSD
byte-identical check, uninstall test.
