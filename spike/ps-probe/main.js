// Phase 0 spike probe. Plain JS, no build. Every Photoshop call is a hypothesis:
// wrap it, time it, log success or failure. Never touch documents we did not create,
// except read-only calls on the active document.
const ps = require('photoshop');
const { app, action, core, imaging } = ps;
const uxp = require('uxp');

const SERVER = 'ws://127.0.0.1:47821';
const $ = (id) => document.getElementById(id);
const now = () => performance.now();

// ---------- logging + WebSocket ----------
let ws = null, wsOpen = false, curExp = 'misc';
const pending = [];
function connect() {
  try {
    ws = new WebSocket(SERVER);
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => { wsOpen = true; $('status').textContent = 'server: connected'; while (pending.length) ws.send(pending.shift()); };
    ws.onclose = () => { wsOpen = false; $('status').textContent = 'server: disconnected (retry 2 s)'; setTimeout(connect, 2000); };
    ws.onerror = (e) => { ui(`ws error ${e && e.message ? e.message : ''}`); };
    ws.onmessage = (m) => { if (typeof m.data === 'string') onServerMsg(JSON.parse(m.data)); };
  } catch (e) {
    ui(`ws construct failed: ${e}`); setTimeout(connect, 2000);
  }
}
function ui(text) {
  const el = $('log');
  el.textContent += text + '\n';
  if (el.textContent.length > 20000) el.textContent = el.textContent.slice(-15000);
  el.scrollTop = el.scrollHeight;
  console.log('[ps-tl]', text);
}
function log(rec, show = true) {
  const r = { exp: curExp, ts: Date.now(), ...rec };
  const s = JSON.stringify(r, (k, v) => (typeof v === 'bigint' ? String(v) : v));
  if (wsOpen) ws.send(s); else if (pending.length < 5000) pending.push(s);
  if (show) ui(`${r.kind}: ${s.slice(0, 160)}`);
}
async function attempt(label, fn) {
  const t0 = now();
  try { const v = await fn(); log({ kind: 'ok', label, ms: +(now() - t0).toFixed(2), value: v }); return v; }
  catch (e) { log({ kind: 'fail', label, ms: +(now() - t0).toFixed(2), error: String(e && e.message || e) }); return undefined; }
}
const modal = (name, fn) => core.executeAsModal(fn, { commandName: `ps-tl ${name}` });
function stats(arr) {
  const a = [...arr].sort((x, y) => x - y), q = (p) => a[Math.min(a.length - 1, Math.floor(p * a.length))];
  return { n: a.length, min: +a[0].toFixed(1), p50: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), max: +a[a.length - 1].toFixed(1) };
}

// ---------- history snapshot (read only) ----------
function historyInfo() {
  const d = app.activeDocument;
  if (!d) return { doc: null };
  const t0 = now();
  const hs = d.historyStates, act = d.activeHistoryState;
  let idx = -1;
  for (let i = 0; i < hs.length; i++) if (hs[i].id === act.id) { idx = i; break; }
  return { doc: d.id, saved: d.saved, len: hs.length, idx, activeId: act.id, activeName: act.name, readMs: +(now() - t0).toFixed(2) };
}

// ---------- S1 events ----------
const S1_EVENTS = ['make', 'delete', 'select', 'set', 'move', 'duplicate', 'fill', 'paste', 'pasteInto',
  'transform', 'placeEvent', 'gradientClassEvent', 'open', 'close', 'save', 'newDocument', 'canvasSize',
  'imageSize', 'crop', 'historyStateChanged', 'undoEvent', 'redoEvent', 'hide', 'show', 'rasterizeLayer',
  'mergeLayersNew', 'flattenImage', 'addNoise', 'gaussianBlur', 'invert', 'levels', 'curves',
  'hueSaturation', 'stroke', 'cut', 'copy', 'clearEvent', 'flip', 'rotateEventEnum', 'reset', 'toggle',
  'paint', 'brush', 'eraser', 'zoom', 'rotateView'];
let s1Poll = null, lastHist = null, s1Listening = false;
function onPsEvent(event, descriptor) {
  const t = now();
  let h; try { h = historyInfo(); } catch (e) { h = { err: String(e) }; }
  log({ kind: 'event', event, descriptor, hist: h, handlerMs: +(now() - t).toFixed(2) });
}
async function s1Start() {
  curExp = 's1';
  if (s1Listening) return;
  await attempt('addNotificationListener(all)', () => action.addNotificationListener(['all'], (e, d) => onPsEvent(`ALL:${e}`, d)));
  await attempt('addNotificationListener(list)', () => action.addNotificationListener(S1_EVENTS, onPsEvent));
  // Fallback measurement: 4 Hz poll of the active history state, logs only changes + cost.
  const costs = [];
  lastHist = historyInfo();
  s1Poll = setInterval(() => {
    try {
      const h = historyInfo(); costs.push(h.readMs);
      if (!lastHist || h.activeId !== lastHist.activeId || h.len !== lastHist.len || h.doc !== lastHist.doc) {
        log({ kind: 'poll_change', from: lastHist, to: h });
        lastHist = h;
      }
      if (costs.length === 240) { log({ kind: 'poll_cost', ...stats(costs) }); costs.length = 0; }
    } catch (e) { /* no document */ }
  }, 250);
  s1Listening = true;
  ui('S1 listening. Do each step, press "Mark step" before each.');
}
async function s1Stop() {
  clearInterval(s1Poll); s1Poll = null;
  await attempt('removeNotificationListener', async () => { await action.removeNotificationListener(['all'], onPsEvent).catch(() => {}); await action.removeNotificationListener(S1_EVENTS, onPsEvent); });
  s1Listening = false;
}
let markN = 0;
function s1Mark() { markN++; log({ kind: 'mark', n: markN, hist: (() => { try { return historyInfo(); } catch { return null; } })() }); }

// ---------- S2 snapshots ----------
async function makeDoc(name, w, h, layers, opts = {}) {
  return modal(`create ${name}`, async () => {
    const doc = await app.documents.add({ width: w, height: h, resolution: 72, name, mode: opts.mode || 'RGBColorMode', depth: opts.depth || 8, fill: 'white' });
    for (let i = 0; i < layers; i++) {
      await doc.createLayer({ name: `L${i}`, opacity: 60 });
      await action.batchPlay([{ _obj: 'fill', using: { _enum: 'fillContents', _value: 'color' },
        color: { _obj: 'RGBColor', red: (i * 53) % 255, grain: (i * 97) % 255, blue: (i * 31) % 255 }, opacity: { _unit: 'percentUnit', _value: 100 }, mode: { _enum: 'blendMode', _value: 'normal' } }], {});
      if (i % 10 === 0) await action.batchPlay([{ _obj: 'addNoise', distort: { _enum: 'distort', _value: 'uniform' }, noise: { _unit: 'percentUnit', _value: 40 }, monochromatic: false }], {});
    }
    return doc.id;
  });
}
async function s2Docs() {
  curExp = 's2';
  const specs = [['tl-2k-1', 2048, 2048, 1], ['tl-4k-1', 3840, 2160, 1], ['tl-4k-60', 3840, 2160, 60],
    ['tl-8k-1', 7680, 4320, 1], ['tl-8k-60', 7680, 4320, 60]];
  for (const [n, w, h, l] of specs) await attempt(`create ${n}`, () => makeDoc(n, w, h, l));
  await attempt('create tl-4k-16bit', () => makeDoc('tl-4k-16bit', 3840, 2160, 5, { depth: 16 }));
  await attempt('create tl-4k-cmyk', () => makeDoc('tl-4k-cmyk', 3840, 2160, 5, { mode: 'CMYKColorMode' }));
  ui('Test docs created (scratch only, never saved).');
}
function fitLongEdge(w, h, edge = 1920) { const s = Math.min(1, edge / Math.max(w, h)); return { width: Math.round(w * s), height: Math.round(h * s) }; }
async function snapOnce(doc, { inModal = true, jpeg = false } = {}) {
  const target = fitLongEdge(doc.width, doc.height);
  const t0 = now(); let tPix, tData, tJpg, bytes = 0;
  const run = async () => {
    const res = await imaging.getPixels({ documentID: doc.id, targetSize: target, componentSize: 8, applyAlpha: true, colorSpace: 'RGB' });
    tPix = now();
    const data = await res.imageData.getData({ chunky: true });
    tData = now(); bytes = data.byteLength;
    let jpgLen = 0;
    if (jpeg) { const b64 = await imaging.encodeImageData({ imageData: res.imageData, base64: true }); jpgLen = b64.length; tJpg = now(); }
    const out = { w: res.imageData.width, h: res.imageData.height, comps: res.imageData.components, jpgLen };
    res.imageData.dispose();
    return { out, data };
  };
  const r = inModal ? await modal('snapshot', run) : await run();
  return { total: now() - t0, pix: tPix - t0, data: tData - tPix, jpg: jpeg ? tJpg - tData : 0, bytes, ...r.out, raw: r.data };
}
async function s2Bench() {
  curExp = 's2';
  const doc = app.activeDocument; if (!doc) return ui('no active doc');
  const before = historyInfo();
  // Does getPixels need executeAsModal?
  await attempt('getPixels outside modal', async () => { const r = await snapOnce(doc, { inModal: false }); return { ms: r.total }; });
  for (const jpeg of [false, true]) {
    const tot = [], pix = [], dat = [], jpg = [];
    let last;
    for (let i = 0; i < 50; i++) {
      try { last = await snapOnce(doc, { jpeg }); tot.push(last.total); pix.push(last.pix); dat.push(last.data); jpg.push(last.jpg); }
      catch (e) { log({ kind: 'fail', label: 'snap', error: String(e) }); break; }
    }
    if (tot.length) log({ kind: 'bench', doc: doc.name, docW: doc.width, docH: doc.height, layers: doc.layers.length, bitsPerChannel: doc.bitsPerChannel, mode: doc.mode,
      jpeg, out: { w: last.w, h: last.h, comps: last.comps, rawBytes: last.bytes, jpgB64Len: last.jpgLen },
      total: stats(tot), getPixels: stats(pix), getData: stats(dat), encodeJpeg: jpeg ? stats(jpg) : null });
  }
  const after = historyInfo();
  log({ kind: 'side_effects', before, after, historyChanged: before.len !== after.len || before.activeId !== after.activeId, dirtied: before.saved !== after.saved });
}
async function s2Paint() {
  // Snap every 500 ms for 60 s while the owner paints; measure snapshot time + event-loop drift.
  curExp = 's2';
  const doc = app.activeDocument; if (!doc) return ui('no active doc');
  ui('Paint continuously for 60 s now.');
  const tot = [], drift = []; let busy = false, skipped = 0, lastTick = now();
  const tick = setInterval(() => { const t = now(); drift.push(t - lastTick - 50); lastTick = t; }, 50);
  const snap = setInterval(async () => {
    if (busy) { skipped++; return; }
    busy = true;
    try { const r = await snapOnce(doc, { jpeg: true }); tot.push(r.total); } catch (e) { log({ kind: 'fail', label: 'paint snap', error: String(e) }, false); }
    busy = false;
  }, 500);
  await new Promise((r) => setTimeout(r, 60000));
  clearInterval(tick); clearInterval(snap);
  log({ kind: 'paint_bench', doc: doc.name, snaps: tot.length ? stats(tot) : null, skippedBusy: skipped, loopDriftMs: stats(drift.map((d) => Math.max(0, d))) });
  ui('Done. Did strokes lag? Tell Claude.');
}
async function s2Side() {
  curExp = 's2';
  const doc = app.activeDocument; if (!doc) return ui('no active doc');
  const before = historyInfo();
  for (let i = 0; i < 10; i++) await snapOnce(doc, { jpeg: true });
  const after = historyInfo();
  log({ kind: 'side_effects', doc: doc.name, before, after, historyChanged: before.len !== after.len || before.activeId !== after.activeId, dirtied: before.saved !== after.saved });
}

// ---------- S3 view ----------
const VIEW_PROPS_DOC = ['zoom', 'viewInfo', 'canvasRotation', 'rotation', 'viewTransform', 'center', 'scrollPosition', 'viewBounds', 'documentArea', 'resolution'];
const VIEW_PROPS_APP = ['viewInfo', 'panelList', 'windowBounds', 'canvasRotation', 'zoom'];
async function getProp(target, prop) {
  const t = target === 'doc' ? { _ref: 'document', _enum: 'ordinal', _value: 'targetEnum' } : { _ref: 'application', _enum: 'ordinal', _value: 'targetEnum' };
  const [r] = await action.batchPlay([{ _obj: 'get', _target: [{ _property: prop }, t] }], {});
  return r;
}
async function s3Probe() {
  curExp = 's3';
  for (const p of VIEW_PROPS_DOC) await attempt(`doc.${p}`, () => getProp('doc', p));
  for (const p of VIEW_PROPS_APP) await attempt(`app.${p}`, () => getProp('app', p));
  await attempt('doc full get', async () => { const [r] = await action.batchPlay([{ _obj: 'get', _target: [{ _ref: 'document', _enum: 'ordinal', _value: 'targetEnum' }] }], {}); return Object.keys(r); });
  await attempt('dom zoom', () => app.activeDocument.zoom);
}
async function s3Poll() {
  curExp = 's3';
  ui('Polling 60 s: zoom, rotate (R), pan (Space), Fit on Screen.');
  const props = ['zoom', 'viewInfo', 'canvasRotation'];
  let last = '', costs = [];
  const iv = setInterval(async () => {
    const t0 = now(); const vals = {};
    for (const p of props) { try { vals[p] = (await getProp('doc', p))[p]; } catch (e) { vals[p] = `ERR ${e}`; } }
    costs.push(now() - t0);
    const s = JSON.stringify(vals);
    if (s !== last) { log({ kind: 'view_change', vals }, false); last = s; }
  }, 66);
  await new Promise((r) => setTimeout(r, 60000));
  clearInterval(iv);
  log({ kind: 'view_poll_cost', ...stats(costs) });
}

// ---------- S4 bridge ----------
let ackWaiter = null;
function onServerMsg(m) { if (m.type === 'binary_ack' && ackWaiter) { ackWaiter(m); ackWaiter = null; } }
async function s4Tput() {
  curExp = 's4';
  for (const mb of [1, 4, 8]) {
    const buf = new Uint8Array(mb * 1024 * 1024); for (let i = 0; i < buf.length; i += 4096) buf[i] = i & 255;
    const times = [];
    for (let i = 0; i < 20; i++) {
      const t0 = now();
      await new Promise((res) => { ackWaiter = res; ws.send(buf.buffer); });
      times.push(now() - t0);
    }
    const s = stats(times);
    log({ kind: 'throughput', mb, ...s, mbPerSecP50: +(mb / (s.p50 / 1000)).toFixed(1) });
  }
}
async function s4Disc() {
  curExp = 's4';
  const fs = uxp.storage.localFileSystem;
  await attempt('os.homedir', () => require('os').homedir());
  await attempt('dataFolder path', async () => (await fs.getDataFolder()).nativePath);
  await attempt('read %APPDATA% discovery file', async () => {
    const home = require('os').homedir();
    const p = `${home}\\AppData\\Roaming\\ps-timelapse\\companion.json`;
    const e = await fs.getEntryWithUrl(`file:${p.replace(/\\/g, '/')}`);
    return JSON.parse(await e.read());
  });
  await attempt('require(fs) readFileSync', () => {
    const home = require('os').homedir();
    return require('fs').readFileSync(`${home}\\AppData\\Roaming\\ps-timelapse\\companion.json`, { encoding: 'utf-8' });
  });
}
async function s4Launch() {
  curExp = 's4';
  await attempt('shell.openPath(start.cmd)', () => uxp.shell.openPath('D:\\development\\ps-timelapse\\spike\\probe-server\\start.cmd'));
}

// ---------- wiring ----------
const wire = { 's1-start': s1Start, 's1-stop': s1Stop, 's1-mark': s1Mark, 's2-docs': s2Docs, 's2-bench': s2Bench,
  's2-paint': s2Paint, 's2-side': s2Side, 's3-probe': s3Probe, 's3-poll': s3Poll, 's4-tput': s4Tput,
  's4-disc': s4Disc, 's4-launch': s4Launch, clear: () => { $('log').textContent = ''; } };
for (const [id, fn] of Object.entries(wire)) $(id).addEventListener('click', () => Promise.resolve(fn()).catch((e) => ui(`${id} crashed: ${e}`)));
log({ kind: 'boot', host: { name: uxp.host.name, version: uxp.host.version, uxp: uxp.versions && uxp.versions.uxp }, psVersion: app.version }, true);
connect();
