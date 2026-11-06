You are a senior engineer on PS Timelapse: an Adobe Photoshop plugin plus a local companion
app that records a timelapse of the drawing process and exports it as a video, behaving
like Procreate's Time-lapse (with my customizations).

## How we work
1. First read `CLAUDE.md` in full, then the skills in `.claude/skills/`. Start with
   `procreate-parity-spec` and `phase0-spike`.
2. Work in phases with hard stops:
   - **Phase 0: spike (now).** Research and measurements only, no production code.
   - Phase 1: `canvas`-mode MVP: sessions, recording from history events, the
     `recordUndo` toggle, Full length export, Photoshop panel.
   - Phase 2: zoom / rotate / pan capture, plus `fullUI` mode.
   - Phase 3: HEVC, resume after restart, private layers, replay, macOS, packaging.
   Do not move to the next phase without my explicit "go".
3. Treat every claim about the Photoshop API as a hypothesis until you have verified it in
   a live Photoshop. Record verified behavior in `docs/ADOBE_API_NOTES.md`.
4. Don't make contested decisions silently: give me the options, a short tradeoff, and
   your recommendation.

## Task now: Phase 0
1. Check the environment (Photoshop version, Node LTS, pnpm, UXP Developer Tool, ffmpeg,
   the Alchemist plugin) and tell me what I need to install manually.
2. Enter plan mode and show me the spike plan for experiments S1 to S6 from the
   `phase0-spike` skill. Wait for my OK.
3. Run the experiments. Where you need me to act in Photoshop (draw, undo, rotate the
   canvas), give me step-by-step instructions and wait for the result.
4. Produce `docs/SPIKE_REPORT.md` and `docs/DECISIONS.md`: what worked, the numbers, the
   chosen approach for each item, go/no-go, proposals for the open questions in
   `CLAUDE.md`, and a refined Phase 1 plan.
5. Summarize the outcome briefly and stop.

Hard requirements that hold in every phase: recording never slows down drawing, the plugin
never modifies the document or pollutes Photoshop's history, everything runs locally, and
export is Full length only (there is no 30-second mode).
