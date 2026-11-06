# Phase 0 spike (throwaway)

Nothing in here is production code. It exists to measure Photoshop and toolchain behavior.

- `ps-probe/`  UXP panel (plain JS, no build). Load `ps-probe/manifest.json` in the UXP Developer Tool.
- `probe-server/`  Node WebSocket logger on `127.0.0.1:47821`. Writes `results/*.jsonl`.
- `results/`  raw measurements (git-ignored except the summaries we choose to keep).

Run the server:
```
cd spike/probe-server
pnpm install
node server.mjs
```
