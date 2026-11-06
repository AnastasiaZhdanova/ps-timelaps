---
name: video-export-ffmpeg
description: How the companion turns a session's live frames into a Full length video with ffmpeg, covering resolution tiers and even-dimension rules, quality presets, H.264 and HEVC settings, hardware encoder detection, constant playback fps, last-frame hold, progress reporting and error handling. Use this skill when implementing or tuning export, choosing encoder flags, or debugging playback compatibility or ffmpeg failures.
---

# Video export with ffmpeg

Export only produces the **Full length** video. There is no 30-second mode.

## Input
Live frames from the timeline in sequence order. Playback is constant-rate: every frame
lasts `1 / playbackFps` seconds (default 30 fps). Real drawing time is not preserved.
Append the last frame again for `holdLastFrameSeconds`.

## Output size
Resolution tier is the maximum long edge: `1080p → 1920`, `1440p → 2560`, `4k → 3840`.
Derive width and height from the canvas aspect ratio, fit inside the tier, round both
down to even numbers (yuv420p requires even sizes). Frames are already stored at this
size, so no scaling happens at export. In `fullUI` mode the size comes from the window
capture, scaled the same way.

## Feeding ffmpeg
Prefer one long-lived ffmpeg process fed through stdin with `-f image2pipe -framerate N
-c:v mjpeg -i -` (frames are JPEG). Fall back to a concat list file if piping proves
fragile. Stream frames; never load the whole session into memory.

## Encoder presets (starting points, tune in Phase 0 S6)
| quality | H.264 (libx264) | HEVC (libx265) |
|---|---|---|
| good | `-crf 20 -preset veryfast` | `-crf 24 -preset veryfast` |
| high | `-crf 17 -preset medium` | `-crf 21 -preset medium` |
| max  | `-crf 14 -preset slow`   | `-crf 18 -preset slow` |
Common flags: `-pix_fmt yuv420p -movflags +faststart`; for HEVC add `-tag:v hvc1` so
Apple players accept the file. Always output `.mp4`.

## Hardware encoders
Detect with `ffmpeg -encoders` and a 1-second test encode, never by name alone. Windows
candidates: `h264_nvenc`, `h264_qsv`, `h264_amf` (and the `hevc_` variants). Offer
"Use GPU encoder when available" with software as the fallback. macOS later:
`h264_videotoolbox`. Hardware output quality is lower per bitrate; label it.

## Progress and errors
Run with `-progress pipe:1`, report percent to the plugin (frames done / total). Support
cancel (kill the process, delete the partial file). Surface ffmpeg's last stderr lines on
failure. Write to a temp file in the target directory, then rename on success.

## Licensing note
`libx264` and `libx265` are GPL. Fine for personal use. Read `packaging-release` before
distributing a build that bundles them.

## Tests
Unit-test dimension math (odd canvas sizes, portrait, extreme aspect) and the command
builder. Integration test: generate 60 synthetic frames, export, probe with `ffprobe`
for duration = frames / fps + hold, codec, pix_fmt and even dimensions.
