const T = {
  "opt_placeholder": "Choose your assignment",
  "opt_label": "Week {n} · {title}",
  "optgroup": "Week {n}",
  "pick_line": "Pick yours to see what it asks for.",
  "said_needed": "Still needed: ",
  "said_added": "Added: ",
  "count_sep": ", ",
  "count_added": " added",
  "canvas_full": "Full instructions in Canvas",
  "fig_caption": "{label}",
  "fig_larger": "Show {label} larger",
  "fig_smaller": "Show {label} smaller",
  "new_tab": " (opens in a new tab)",
  "dz_title": "Drop files here",
  "dz_over": "Drop to check these files",
  "hint_loading": "Files you add now are checked in a moment.",
  "hint_paused": "The file check is paused.",
  "hint_cantrun": "This browser can't run the check.",
  "hint_boot404": "This page was just updated. Reload it, then add your files.",
  "see_result": "See the result",
  "files_h": "Your files",
  "remove": "Remove {file}",
  "inside_one": "1 file inside",
  "inside_many": "{n} files inside",
  "tag_not_read": "not read",
  "tag_duplicate": "same as the one above",
  "entry_more": "and {n} more",
  "replaced": "Replaced {old} with {new}.",
  "undo": "Undo",
  "result_here": "Your result shows here.",
  "getting_ready": "Getting ready. The first visit takes a few seconds.",
  "pick_to_check": "Pick your assignment in step 1 to check these files.",
  "blocked": "Use the list in step 1, then submit in Canvas as usual.",
  "checking_head": "Checking your files…",
  "checking_line": "This takes a few seconds.",
  "checking_slow": "Checking your part's size. The first check can take up to a minute.",
  "still_checking": "Still checking your part…",
  "open_canvas": "Open the assignment in Canvas",
  "mark_ok": "Mark as OK",
  "more_one": "Show 1 more note",
  "more_many": "Show {n} more notes",
  "looks_summary": "What this page checks",
  "start_over": "Start over",
  "banner_updated": "The checks were updated. Reload to use them; you'll add your files again.",
  "reload": "Reload page",
  "banner_paused": "The file check is paused for now; submit in Canvas as usual.",
  "banner_cantrun": "This browser can't run the check; use a current Chrome, Edge or Firefox.",
  "live_checking": "Checking your files…",
  "live_removed": "Removed {file}.",
  "live_removed_checking": "Removed {file}. Checking your files…",
  "live_replaced_checking": "Replaced {old} with {new}. Checking your files…",
  "live_marked": "Marked as OK.",
  "live_moved_back": "Moved back to your notes.",
  "done": " (done)"
};
const STAMP = JSON.parse(document.getElementById("precheck-stamp").textContent);
const BASE = new URL("./", document.baseURI).href;
const DROP_BYTES = 150 * 1024 * 1024;
const FOLDER_FILES = 2e3;
const WATCHDOG_MS = 6e4;
const WAIT_MS = 12e4;
const SLOW_MS = 5e3;
const READ_AT_ONCE = 4;
const VERSION_MS = 1e4;
const HEAVY_MB = 256;
const ARCHIVE_EXT = ["zip", "7z"];
const DEFAULT_FLAGS = { paused: false, demote: {}, mute: [], stages: [1], stage_from_week: {} };
const BACK_RE = /^https:\/\/sdccd\.instructure\.com\/courses\/(\d+)\/assignments\/(\d+)$/;
const HOWTO_PATH = "pages/how-to-submit-your-work";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else e.setAttribute(k, v === true ? "" : String(v));
  }
  for (const k of kids.flat()) if (k != null && k !== false && k !== "") e.append(k);
  return e;
}
function syncChildren(parent, kids) {
  for (const c of Array.from(parent.childNodes)) if (!kids.includes(c)) c.remove();
  kids.forEach((k, i) => {
    if (parent.childNodes[i] !== k) parent.insertBefore(k, parent.childNodes[i] || null);
  });
}
function fmt(key, vals = {}) {
  return T[key].replace(/\{(\w+)\}/g, (m, k) => k in vals ? String(vals[k]) : m);
}
function fmtNodes(key, vals = {}) {
  const out = [];
  let at = 0;
  const s = T[key];
  s.replace(/\{(\w+)\}/g, (m, k, i) => {
    if (i > at) out.push(s.slice(at, i));
    out.push(k in vals ? vals[k] : m);
    at = i + m.length;
    return m;
  });
  if (at < s.length) out.push(s.slice(at));
  return out;
}
const fileSpan = (name) => h("span", { class: "fn", translate: "no" }, name);
const uiSpan = (name) => h("span", { class: "ui", translate: "no" }, name);
function segNodes(segs) {
  return (segs || []).map((s) => {
    if (s.t === "file") return fileSpan(s.v);
    if (s.t === "ui") return uiSpan(s.v);
    if (s.t === "instance") {
      const f = document.createDocumentFragment();
      f.append(h("span", { class: "fn", translate: "no", "aria-hidden": "true" }, s.v), h("span", { class: "sr-only" }, s.say || s.v));
      return f;
    }
    return document.createTextNode(s.v);
  });
}
function uiNodes(text) {
  if (!text) return [];
  const names = (S.proj && S.proj.ui_names || []).slice().sort((a, b) => b.length - a.length);
  const out = [];
  let rest = String(text);
  while (rest) {
    let best = null;
    for (const n of names) {
      const i = rest.indexOf(n);
      if (i !== -1 && (best === null || i < best.i)) best = { i, n };
    }
    if (!best) {
      out.push(rest);
      break;
    }
    if (best.i > 0) out.push(rest.slice(0, best.i));
    out.push(uiSpan(best.n));
    rest = rest.slice(best.i + best.n.length);
  }
  return out;
}
const P = {
  fix: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5"/><circle cx="12" cy="16.6" r="1.15" fill="currentColor" stroke="none"/>',
  look: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.4 15.4 5.1 5.1"/>',
  tip: '<path d="M9.2 17.6h5.6"/><path d="M10.2 20.6h3.6"/><path d="M12 3a6 6 0 0 0-3.7 10.7c.7.6 1.2 1.4 1.2 2.3v.6h5v-.6c0-.9.5-1.7 1.2-2.3A6 6 0 0 0 12 3z"/>',
  nc: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  ok: '<circle cx="12" cy="12" r="9"/><path d="m8.4 12.3 2.5 2.5 4.8-5.1"/>',
  needed: '<circle cx="12" cy="12" r="9" stroke-dasharray="3 2.6"/><path d="M12 8.5v7M8.5 12h7"/>',
  checking: '<rect x="5" y="4.5" width="14" height="17" rx="2"/><rect x="9" y="2.5" width="6" height="4" rx="1"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15.5-4.8-4.8L7 20"/>',
  pdf: '<path d="M5 8.5V4a2 2 0 0 1 2-2h6l4 4v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2"/><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M2 9h11a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1zM2 10h1v5H2zM3 10h2v1H3zM4 11h1v1H4zM3 12h2v1H3zM6 10h1v5H6zM7 10h1v1H7zM7 14h1v1H7zM8 11h1v3H8zM10 10h1v5h-1zM11 10h2v1h-2zM11 12h1v1h-1z"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9"/><path d="M10 13h4"/>',
  pause: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>',
  warn: '<path d="M10.3 4.2 2.7 17.5a2 2 0 0 0 1.7 3h15.2a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4.2"/><circle cx="12" cy="17" r="1.1" fill="currentColor" stroke="none"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.75" r="1.1" fill="currentColor" stroke="none"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  ext: '<path d="M7.5 16.5 16.5 7.5"/><path d="M9 7.5h7.5V15"/>',
  chev: '<path d="m9.5 6 6 6-6 6"/>',
  empty: '<circle cx="12" cy="12" r="8.5"/>',
  check: '<circle cx="12" cy="12" r="9" fill="currentColor" stroke="none"/><path d="m8.2 12.4 2.6 2.6 5-5.4" stroke="var(--surface)" stroke-width="2.2"/>',
  half: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none"/>'
};
const VB = { pdf: 20 };
const VERDICT_ICON = { "dashed-plus": "needed", "alert-circle": "fix", magnifier: "look", "dash-circle": "nc", "check-circle": "ok", clipboard: "checking" };
const SVG_NS = document.querySelector("#dropzone svg").namespaceURI;
const iconCache = {};
function icon(name, size = 20, cls = "ico") {
  const w = name === "ok" ? 1.5 : 2;
  const key = `${name}|${size}|${cls}`;
  if (!iconCache[key]) {
    const vb = VB[name] || 24;
    const src = `<svg xmlns="${SVG_NS}" class="${cls}" width="${size}" height="${size}" viewBox="0 0 ${vb} ${vb}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[name]}</svg>`;
    iconCache[key] = new DOMParser().parseFromString(src, "image/svg+xml").documentElement;
  }
  return document.importNode(iconCache[key], true);
}
function extLink(href, cls, ...label) {
  return h("a", { class: cls, href, target: "_blank", rel: "noopener noreferrer" }, ...label, icon("ext", 14, "ext-ico"), h("span", { class: "sr-only" }, T.new_tab));
}
function fnv1a(s) {
  let x = 2166136261;
  for (const b of new TextEncoder().encode(s)) x = Math.imul(x ^ b, 16777619) >>> 0;
  return x.toString(16).padStart(8, "0");
}
const noteKeyText = (n) => `${n.id}|${n.subject == null ? "" : n.subject}|${n.file == null ? "" : n.file}`;
const sameKey = (a, b) => a && b && a.id === b.id && (a.subject ?? null) === (b.subject ?? null) && (a.file ?? null) === (b.file ?? null);
const listKey = (name) => String(name).normalize("NFC").toLowerCase();
function extOf(name) {
  const i = String(name).lastIndexOf(".");
  return i > 0 ? String(name).slice(i + 1).toLowerCase() : "";
}
const isArchiveName = (name) => ARCHIVE_EXT.includes(extOf(name));
const isArchiveRow = (row) => row.kind === "file" && isArchiveName(row.name);
const S = {
  proj: null,
  projPending: true,
  slug: null,
  back: null,
  rows: [],
  groups: 0,
  listVersion: 0,
  acks: [],
  replace: null,
  presented: null,
  presentedFor: null,
  lastForSlug: null,
  flags: Object.assign({}, DEFAULT_FLAGS),
  everReady: false,
  checking: false,
  presenting: false,
  stage2: false,
  checkingSince: 0,
  waitSlow: false,
  paused: false,
  cantRun: false,
  boot404: false,
  updated: false,
  showAll: false,
  looksOpen: false,
  open: [],
  figOpen: false,
  overlay: false,
  run: 0
};
const W = { worker: null, gen: 0, ready: false, bootFails: 0, heavy: false, hasResult: false, boot: null, firstMsg: false, quiet: false };
const Q = { nextRun: 0, inflight: null, waiting: null, ignoreThrough: 0, lastPosted: 0, timer: 0, phase: null, pkg: null, due: 0, slowAt: 0, readGate: null, versionPending: false, noProgressTimeouts: 0 };
function moduleWorkers() {
  let read = false;
  try {
    new Worker("//[", { get type() {
      read = true;
      return "module";
    } });
  } catch (err) {
  }
  return read;
}
function canRun() {
  if (location.protocol === "file:") return false;
  try {
    if (typeof WebAssembly !== "object" || !WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]))) return false;
  } catch (err) {
    return false;
  }
  return typeof Worker === "function" && moduleWorkers();
}
function readParams() {
  const q = new URLSearchParams(location.search);
  const back = q.get("back");
  const m = back ? BACK_RE.exec(back) : null;
  S.back = m ? { href: back, origin: new URL(back).origin, course: m[1], assignment: m[2] } : null;
  return q.get("a");
}
const howtoHref = (anchor) => S.back ? `${S.back.origin}/courses/${S.back.course}/${HOWTO_PATH}${anchor ? `#${anchor}` : ""}` : null;
const assignmentHref = () => S.back && S.back.assignment ? S.back.href : null;
async function fetchVersion() {
  try {
    const r = await fetch(new URL("version.json", BASE).href, { cache: "no-store", signal: AbortSignal.timeout(VERSION_MS) });
    if (!r.ok) return;
    const v = await r.json();
    if (!v || typeof v !== "object") return;
    if (typeof v.build === "string" && v.build !== STAMP.build) S.updated = true;
    const f = v.flags && typeof v.flags === "object" ? v.flags : {};
    const plain = (o) => !!o && typeof o === "object" && !Array.isArray(o);
    S.flags = {
      paused: f.paused === true,
      demote: f.demote && typeof f.demote === "object" ? f.demote : {},
      mute: Array.isArray(f.mute) ? f.mute : [],
      stages: Array.isArray(f.stages) ? f.stages : [1],
      stage_from_week: plain(f.stage_from_week) ? f.stage_from_week : {}
    };
  } catch (err) {
  }
}
async function fetchProjection() {
  try {
    const r = await fetch(new URL(STAMP.assets.assignments, BASE).href);
    if (r.status === 404) {
      S.updated = true;
      return null;
    }
    if (!r.ok) return null;
    const p = await r.json();
    return p && p.schema === 1 && Array.isArray(p.order) && p.assignments ? p : null;
  } catch (err) {
    return null;
  }
}
function startWorker(quietly) {
  stopWorker();
  W.gen += 1;
  const gen = W.gen;
  Object.assign(W, { ready: false, hasResult: false, heavy: false, firstMsg: false, quiet: !!quietly });
  const workerURL = new URL(STAMP.assets.worker, BASE).href;
  W.boot = URL.createObjectURL(new Blob([`import ${JSON.stringify(workerURL)};`], { type: "text/javascript" }));
  let w;
  try {
    w = new Worker(W.boot, { type: "module", name: "precheck" });
  } catch (err) {
    bootFailed(gen, null);
    return;
  }
  W.worker = w;
  w.onmessage = (e) => onWorkerMessage(gen, e.data);
  w.onerror = (e) => {
    e.preventDefault();
    onWorkerError(gen, workerURL);
  };
  w.onmessageerror = () => onWorkerError(gen, workerURL);
  w.postMessage({ type: "init", base: BASE, build: STAMP.build, assets: STAMP.assets });
}
function revokeBoot() {
  if (W.boot) {
    URL.revokeObjectURL(W.boot);
    W.boot = null;
  }
}
function stopWorker() {
  if (W.worker) {
    W.worker.terminate();
    W.worker = null;
  }
  W.ready = false;
  W.hasResult = false;
  revokeBoot();
}
async function onWorkerError(gen, workerURL) {
  if (gen !== W.gen) return;
  if (!W.ready) {
    let status = null;
    if (!W.firstMsg) {
      try {
        const r = await fetch(workerURL, { cache: "no-store" });
        status = r.ok ? null : r.status;
      } catch (err) {
        status = null;
      }
    }
    if (gen === W.gen) bootFailed(gen, status);
    return;
  }
  failed();
}
function bootFailed(gen, status) {
  if (gen !== W.gen) return;
  stopWorker();
  if (status === 404) {
    S.updated = true;
    S.boot404 = true;
    S.cantRun = true;
    supersede(false);
    render();
    return;
  }
  W.bootFails += 1;
  if (W.bootFails >= 2) {
    S.cantRun = true;
    supersede(false);
    render();
    return;
  }
  startWorker(W.quiet);
}
function onWorkerMessage(gen, m) {
  if (gen !== W.gen || !m || typeof m !== "object") return;
  if (!W.firstMsg) {
    W.firstMsg = true;
    revokeBoot();
  }
  switch (m.type) {
    case "boot":
      if (m.phase === "ready") {
        W.ready = true;
        W.bootFails = 0;
        const first = !S.everReady;
        S.everReady = true;
        if (first) {
          try {
            performance.mark("precheck:boot");
          } catch (err) {
          }
        }
        if (first || !W.quiet) {
          if (Q.waiting && !S.checking && S.slug && S.rows.length && !S.paused && !S.cantRun) enterChecking();
          else render();
        }
        pump();
      }
      break;
    case "fatal":
      if (m.phase === "boot") bootFailed(gen, m.status);
      else failed();
      break;
    case "progress":
      if (Q.inflight && m.run === Q.inflight.run) Q.inflight.progress = m.file;
      break;
    case "lazy":
      if (m.phase === "done" && m.status === 404 && !S.updated) {
        S.updated = true;
        renderBanners();
      }
      if (!Q.inflight || m.run !== Q.inflight.run) break;
      if (m.pkg === "numpy") {
        onNumpy(Q.inflight, m);
        break;
      }
      armWatchdog(m.phase === "start" ? "lazy" : "check");
      break;
    case "result":
      onResult(m);
      break;
    case "error":
      if (Q.inflight && m.run === Q.inflight.run) failed();
      break;
    default:
      break;
  }
}
function armWatchdog(phase, pkg = null) {
  clearWatchdog();
  Q.phase = phase;
  Q.pkg = pkg;
  Q.due = performance.now() + (phase === "check" ? WATCHDOG_MS : WAIT_MS);
  setTimer();
}
function setTimer() {
  if (Q.timer) {
    clearTimeout(Q.timer);
    Q.timer = 0;
  }
  if (!Q.phase) return;
  const at = Q.slowAt && Q.slowAt < Q.due ? Q.slowAt : Q.due;
  Q.timer = setTimeout(onTimer, Math.max(0, at - performance.now()));
}
function onTimer() {
  Q.timer = 0;
  if (Q.slowAt && Q.slowAt < Q.due) {
    Q.slowAt = 0;
    slowWait();
    setTimer();
    return;
  }
  onWatchdog();
}
function clearWatchdog() {
  if (Q.timer) {
    clearTimeout(Q.timer);
    Q.timer = 0;
  }
  Q.phase = null;
  Q.pkg = null;
}
function slowWaitFrom() {
  if (!S.checking || S.waitSlow) return;
  const at = S.checkingSince + SLOW_MS;
  if (performance.now() >= at) {
    slowWait();
    return;
  }
  Q.slowAt = at;
  setTimer();
}
function slowWait() {
  if (!S.checking || S.waitSlow) return;
  S.waitSlow = true;
  const line = $("#results .verdict--checking .verdict-line");
  if (line) line.textContent = T.checking_slow;
  announce(T.checking_slow);
}
function startWait() {
  S.checkingSince = performance.now();
  S.waitSlow = false;
  Q.slowAt = 0;
}
function armStage2(inf) {
  if (inf.numpyLoading) armWatchdog("lazy", "numpy");
  else armWatchdog("check");
}
function onNumpy(inf, m) {
  inf.numpyLoading = m.phase === "start";
  if (inf.stage1) armStage2(inf);
}
function readAll(files) {
  return new Promise((resolve) => {
    const out = files.map(() => null);
    const next = [];
    files.forEach((f, i) => {
      if (f) next.push(i);
    });
    const active = [];
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      if (Q.readGate === end) Q.readGate = null;
      for (const rec of active.splice(0)) rec.cancel();
      resolve(out);
    };
    const launch = () => {
      while (!ended && active.length < READ_AT_ONCE && next.length) {
        const i = next.shift();
        const rec = { cancel: null };
        active.push(rec);
        rec.cancel = readOne(files[i], () => {
          if (!ended) armWatchdog("read");
        }, (buf) => {
          active.splice(active.indexOf(rec), 1);
          if (ended) return;
          out[i] = buf;
          if (!next.length && !active.length) end();
          else launch();
        });
      }
    };
    if (!next.length) {
      resolve(out);
      return;
    }
    Q.readGate = end;
    armWatchdog("read");
    launch();
  });
}
function readOne(file, onBytes, done) {
  let over = false;
  let reader = null;
  const finish = (v) => {
    if (!over) {
      over = true;
      done(v);
    }
  };
  const size = file.size;
  let at = 0;
  let buf = null;
  try {
    buf = new Uint8Array(size);
    reader = file.stream().getReader();
  } catch (err) {
    Promise.resolve().then(() => finish(null));
    return () => {
    };
  }
  const pull = () => reader.read().then((r) => {
    if (over) return;
    if (r.done) {
      finish(at === size ? buf.buffer : null);
      return;
    }
    if (at + r.value.byteLength > size) {
      finish(null);
      reader.cancel().catch(() => {
      });
      return;
    }
    buf.set(r.value, at);
    at += r.value.byteLength;
    onBytes();
    pull();
  }, () => finish(null));
  pull();
  return () => {
    if (!over) {
      over = true;
      buf = null;
      reader.cancel().catch(() => {
      });
    }
  };
}
function dropRead() {
  if (!Q.inflight || Q.inflight.posted || Q.inflight.kind !== "check") return;
  Q.inflight = null;
  if (Q.phase === "read") clearWatchdog();
  endRead();
}
function endRead() {
  if (Q.readGate) Q.readGate(null);
}
function supersede(restart = true) {
  const busy = !!(Q.inflight && Q.inflight.posted);
  silence();
  clearWatchdog();
  Q.ignoreThrough = Math.max(Q.ignoreThrough, Q.lastPosted);
  Q.inflight = null;
  Q.waiting = null;
  endRead();
  S.checking = false;
  S.presenting = false;
  S.stage2 = false;
  S.waitSlow = false;
  Q.slowAt = 0;
  if (busy && restart) startWorker(true);
}
function requestCheck(live, queued = null) {
  if (!S.slug || !S.rows.length || S.paused || S.cantRun) return;
  const purpose = "check";
  Q.waiting = { kind: "check", purpose, live };
  if (!S.everReady) {
    render();
    return;
  }
  dropRead();
  if (!S.checking) {
    enterChecking();
    return;
  }
  render();
  if (queued) announce(queued);
  pump();
}
function enterChecking() {
  const live = Q.waiting && Q.waiting.live;
  startWait();
  S.checking = true;
  S.presenting = false;
  render();
  announce(live || T.live_checking);
  Q.versionPending = true;
  fetchVersion().then(() => {
    Q.versionPending = false;
    if (S.flags.paused) {
      enterPaused();
      return;
    }
    renderBanners();
    pump();
  });
}
function enterPaused() {
  S.paused = true;
  supersede();
  S.presented = null;
  S.presentedFor = null;
  render();
}
function pump() {
  if (!Q.waiting || !W.ready || Q.versionPending || S.paused || S.cantRun) return;
  if (Q.inflight && !numpyWaitOnly(Q.inflight, Q.waiting)) return;
  if (Q.inflight) {
    Q.ignoreThrough = Math.max(Q.ignoreThrough, Q.inflight.run);
    Q.inflight = null;
    clearWatchdog();
    S.stage2 = false;
  }
  const w = Q.waiting;
  if (w.kind === "present" && !W.hasResult) Object.assign(w, { kind: "check" });
  if (w.kind === "check" && W.heavy) {
    startWorker(true);
    return;
  }
  Q.waiting = null;
  if (w.kind === "present") postPresent(w);
  else postCheck(w);
}
function numpyWaitOnly(inf, w) {
  return w.kind === "check" && inf.kind === "check" && inf.posted && inf.stage1 && inf.numpyLoading;
}
function uploadsOf(rows) {
  const ups = [];
  for (const r of rows) for (const u of r.ups) ups.push(u);
  return ups;
}
async function postCheck(w) {
  Q.nextRun += 1;
  const run = Q.nextRun;
  Q.slowAt = 0;
  Q.lastPosted = run;
  const ups = uploadsOf(S.rows);
  const pypdf = w.pypdf !== false;
  const numpy = w.numpy === false ? false : null;
  const inflight = {
    run,
    kind: "check",
    purpose: w.purpose,
    focus: w.focus || null,
    ups,
    listVersion: S.listVersion,
    slug: S.slug,
    progress: null,
    pypdf,
    numpy,
    stage1: false,
    numpyLoading: false,
    said: w.said || null,
    drawn: !!w.drawn
  };
  Q.inflight = inflight;
  const statuses = ups.map((u) => u.unfinished ? "unfinished" : u.status);
  const got = await readAll(ups.map((u, i) => statuses[i] === "ok" ? u.file : null));
  if (Q.inflight !== inflight) return;
  if (Q.phase === "read") clearWatchdog();
  const bytes = [];
  const uploads = [];
  ups.forEach((u, i) => {
    let status = statuses[i];
    const buf = status === "ok" && got[i] instanceof ArrayBuffer ? got[i] : null;
    if (status === "ok" && !buf) status = "read_failed";
    bytes.push(buf);
    uploads.push({ name: u.name, size: u.size, group: u.group, group_name: u.group_name, relpath: u.relpath, status });
  });
  if (Q.inflight !== inflight || run <= Q.ignoreThrough || !W.worker) return;
  const assignment = S.proj.assignments[inflight.slug];
  const flags = { demote: S.flags.demote, mute: S.flags.mute, stages: S.flags.stages, stage_from_week: S.flags.stage_from_week };
  const specs = S.proj.specs && typeof S.proj.specs === "object" ? S.proj.specs : null;
  const spec = specs && Object.prototype.hasOwnProperty.call(specs, inflight.slug) ? specs[inflight.slug] : null;
  const msg = { type: "check", run, request: { uploads, assignment, flags, acknowledged: S.acks.slice(), spec }, bytes, pypdf };
  if (numpy === false) msg.numpy = false;
  W.worker.postMessage(msg, bytes.filter(Boolean));
  inflight.posted = true;
  armWatchdog("check");
}
function postPresent(w) {
  Q.nextRun += 1;
  const run = Q.nextRun;
  Q.lastPosted = run;
  Q.inflight = { run, kind: "present", purpose: w.purpose, focus: w.focus || null, ups: uploadsOf(S.rows), listVersion: S.listVersion, slug: S.slug, progress: null };
  W.worker.postMessage({ type: "present", run, acknowledged: S.acks.slice() });
  Q.inflight.posted = true;
  armWatchdog("check");
}
function crashed() {
  const inf = Q.inflight;
  Q.inflight = null;
  clearWatchdog();
  endRead();
  startWorker(true);
  if (!inf) return;
  if (inf.kind === "check") {
    if (inf.progress != null && inf.ups[inf.progress]) {
      inf.ups[inf.progress].unfinished = true;
      Q.noProgressTimeouts = 0;
    } else {
      Q.noProgressTimeouts += 1;
      if (Q.noProgressTimeouts >= 2) {
        for (const u of inf.ups) u.unfinished = true;
        Q.noProgressTimeouts = 0;
      }
    }
  }
  if (!Q.waiting) Q.waiting = { kind: "check", purpose: inf.purpose, focus: inf.focus, live: null, pypdf: inf.pypdf !== false, numpy: inf.numpy, said: inf.said, drawn: inf.drawn };
}
function partsFailed() {
  const inf = Q.inflight;
  Q.inflight = null;
  clearWatchdog();
  startWorker(true);
  const again = { kind: "check", purpose: inf.purpose, focus: inf.focus, live: null, pypdf: inf.pypdf !== false, numpy: false, said: inf.said, drawn: inf.drawn };
  if (!Q.waiting) Q.waiting = again;
  else if (Q.waiting.kind === "present") Q.waiting = Object.assign(again, { purpose: Q.waiting.purpose, focus: Q.waiting.focus });
}
function failed() {
  if (Q.inflight && Q.inflight.stage1) partsFailed();
  else crashed();
}
function lazyExpired() {
  const inf = Q.inflight;
  Q.inflight = null;
  clearWatchdog();
  startWorker(true);
  if (!Q.waiting) Q.waiting = { kind: "check", purpose: inf.purpose, focus: inf.focus, live: null, pypdf: false, numpy: inf.numpy, said: inf.said, drawn: inf.drawn };
}
function onWatchdog() {
  const phase = Q.phase;
  Q.timer = 0;
  Q.phase = null;
  Q.pkg = null;
  if (phase === "read") {
    endRead();
    return;
  }
  if (!Q.inflight || !Q.inflight.posted) return;
  if (Q.inflight.stage1) {
    partsFailed();
    return;
  }
  if (phase === "lazy") lazyExpired();
  else crashed();
}
function onResult(m) {
  const inf = Q.inflight;
  if (!inf || m.run !== inf.run || m.run <= Q.ignoreThrough) return;
  if (inf.kind === "check" && Array.isArray(m.pending) && m.pending.length) {
    stage1Result(inf, m);
    return;
  }
  clearWatchdog();
  Q.inflight = null;
  W.hasResult = true;
  W.heavy = typeof m.heap_mb === "number" && m.heap_mb > HEAVY_MB;
  if (inf.kind === "check") Q.noProgressTimeouts = 0;
  S.stage2 = false;
  if (Q.waiting) {
    setBusy();
    pump();
    return;
  }
  if (inf.listVersion !== S.listVersion || inf.slug !== S.slug) {
    setBusy();
    return;
  }
  draw(m.presented, inf);
}
function stage1Result(inf, m) {
  inf.stage1 = true;
  armStage2(inf);
  if (Q.waiting) {
    pump();
    return;
  }
  if (inf.listVersion !== S.listVersion || inf.slug !== S.slug) return;
  if (m.presented && m.presented.verdict && m.presented.verdict.state === "ready" && inf.purpose === "check") slowWaitFrom();
  if (!m.presented || !m.presented.verdict || m.presented.verdict.state === "ready" || !inf.numpyLoading) return;
  if (inf.purpose !== "check") return;
  S.stage2 = true;
  draw(m.presented, inf, true);
}
function skipName(name, isDir) {
  if (name.startsWith(".") || name === "__MACOSX") return true;
  return !isDir && ["thumbs.db", "desktop.ini"].includes(name.toLowerCase());
}
const readBatch = (reader) => new Promise((resolve, reject) => reader.readEntries(resolve, reject));
const fileOf = (entry) => new Promise((resolve, reject) => entry.file(resolve, reject));
async function walkFolder(dir) {
  const kept = [];
  async function rec(d, rel) {
    const reader = d.createReader();
    const all = [];
    for (; ; ) {
      const batch = await readBatch(reader);
      if (!batch.length) break;
      all.push(...batch);
    }
    for (const e of all) {
      if (skipName(e.name, e.isDirectory)) continue;
      if (e.isDirectory) await rec(e, `${rel}${e.name}/`);
      else if (e.isFile) kept.push({ relpath: `${rel}${e.name}`, entry: e });
    }
  }
  await rec(dir, "");
  kept.forEach((k) => {
    k.key = k.relpath.normalize("NFC");
  });
  kept.sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  return kept;
}
const fileUpload = (file) => ({ name: file.name, file, size: file.size, lastModified: file.lastModified, group: null, group_name: null, relpath: null, status: "ok", unfinished: false });
async function folderRow(dirEntry) {
  const kept = await walkFolder(dirEntry);
  const group = S.groups;
  S.groups += 1;
  const name = dirEntry.name;
  if (kept.length > FOLDER_FILES || !kept.length) {
    return { kind: "folder", name, ups: [{ name, file: null, size: 0, lastModified: null, group, group_name: name, relpath: null, status: kept.length ? "too_big" : "empty_folder", unfinished: false }] };
  }
  const ups = [];
  for (const k of kept) {
    let file = null;
    try {
      file = await fileOf(k.entry);
    } catch (err) {
      file = null;
    }
    const base = k.relpath.slice(k.relpath.lastIndexOf("/") + 1);
    ups.push({ name: base, file, size: file ? file.size : 0, lastModified: file ? file.lastModified : null, group, group_name: name, relpath: k.relpath, status: file ? "ok" : "read_failed", unfinished: false });
  }
  return { kind: "folder", name, ups };
}
function grabItems(dt) {
  const out = [];
  for (const it of Array.from(dt && dt.items || [])) {
    if (it.kind !== "file") continue;
    const entry = typeof it.webkitGetAsEntry === "function" ? it.webkitGetAsEntry() : null;
    const file = it.getAsFile();
    if (entry && entry.isDirectory) out.push({ dir: entry });
    else if (file) out.push({ file });
  }
  return out;
}
async function intake(items) {
  if (S.paused || S.cantRun || !items.length) return;
  const incoming = [];
  for (const it of items) incoming.push(it.dir ? await folderRow(it.dir) : { kind: "file", name: it.file.name, ups: [fileUpload(it.file)] });
  if (S.paused || S.cantRun) return;
  const keep = [];
  for (const it of incoming) {
    if (it.kind === "file") {
      const u = it.ups[0];
      const same = S.rows.concat(keep).some((x) => x.kind === "file" && listKey(x.name) === listKey(u.name) && x.ups[0].size === u.size && x.ups[0].lastModified === u.lastModified);
      if (same) continue;
    }
    keep.push(it);
  }
  if (!keep.length) return;
  let total = 0;
  let over = false;
  for (const it of keep) {
    for (const u of it.ups) {
      if (u.status !== "ok") continue;
      if (over || total + u.size > DROP_BYTES) {
        over = true;
        u.status = "too_big";
        u.file = null;
      } else total += u.size;
    }
  }
  let rows = S.rows.slice();
  let firstReplace = null;
  let replaceMsg = null;
  let ins = null;
  if (keep.some(isArchiveRow) && rows.some(isArchiveRow)) {
    ins = rows.findIndex(isArchiveRow);
    const before = rows.filter(isArchiveRow);
    rows = rows.filter((x) => !isArchiveRow(x));
    const neu = keep.find(isArchiveRow);
    replaceMsg = { old: before[0].name, neu: neu.name, undo: { before, neu: keep.filter(isArchiveRow) } };
    firstReplace = { old: before[0].name, neu: neu.name };
  }
  for (const it of keep) {
    if (isArchiveRow(it)) {
      if (ins === null) rows.push(it);
      else {
        rows.splice(ins, 0, it);
        ins += 1;
      }
      continue;
    }
    const same = rows.findIndex((x) => x.kind === it.kind && listKey(x.name) === listKey(it.name) && !isArchiveRow(x));
    if (same === -1) rows.push(it);
    else {
      if (!firstReplace) firstReplace = { old: rows[same].name, neu: it.name };
      rows[same] = it;
    }
  }
  S.rows = rows;
  S.listVersion += 1;
  S.replace = replaceMsg;
  if (!S.slug) {
    render();
    return;
  }
  if (firstReplace) {
    const names = { old: firstReplace.old, new: firstReplace.neu };
    requestCheck(fmt("live_replaced_checking", names), fmt("replaced", names));
  } else requestCheck(T.live_checking);
}
let intakeChain = Promise.resolve();
function enqueueIntake(items) {
  if (!items.length) return;
  intakeChain = intakeChain.then(() => intake(items)).catch(() => {
  });
}
function removeRow(i) {
  const row = S.rows[i];
  if (!row) return;
  S.rows = S.rows.filter((_, j) => j !== i);
  S.listVersion += 1;
  S.replace = null;
  if (!S.rows.length) {
    supersede();
    S.presented = null;
    S.presentedFor = null;
    S.acks = [];
    S.showAll = false;
    render();
    announce(fmt("live_removed", { file: row.name }));
    $("#choose-files").focus();
    return;
  }
  const next = Math.min(i, S.rows.length - 1);
  if (S.slug) requestCheck(fmt("live_removed_checking", { file: row.name }), fmt("live_removed", { file: row.name }));
  else {
    render();
    announce(fmt("live_removed", { file: row.name }));
  }
  const btn = $$('#files [data-action="remove"]')[next];
  if (btn) btn.focus();
}
function undoReplace() {
  const r = S.replace;
  if (!r || !r.undo) return;
  const at = S.rows.findIndex((x) => r.undo.neu.includes(x));
  let rows = S.rows.filter((x) => !r.undo.neu.includes(x));
  const pos = at === -1 ? rows.length : Math.min(at, rows.length);
  rows = rows.slice(0, pos).concat(r.undo.before, rows.slice(pos));
  S.rows = rows;
  S.listVersion += 1;
  S.replace = null;
  if (S.slug) {
    Q.waiting = { kind: "check", purpose: "check", live: null };
    if (S.everReady) dropRead();
    if (!S.everReady) render();
    else if (!S.checking) enterCheckingQuiet();
    else {
      render();
      pump();
    }
  } else render();
  const idx = S.rows.indexOf(r.undo.before[0]);
  const btn = $$('#files [data-action="remove"]')[idx];
  if (btn) btn.focus();
}
function enterCheckingQuiet() {
  startWait();
  S.checking = true;
  render();
  Q.versionPending = true;
  fetchVersion().then(() => {
    Q.versionPending = false;
    if (S.flags.paused) {
      enterPaused();
      return;
    }
    renderBanners();
    pump();
  });
}
function startOver() {
  supersede();
  S.rows = [];
  S.listVersion += 1;
  S.acks = [];
  S.replace = null;
  S.presented = null;
  S.presentedFor = null;
  S.showAll = false;
  S.open = [];
  render();
  $("#choose-files").focus();
}
function pickAssignment(slug) {
  if (!S.proj || !S.proj.assignments[slug] || slug === S.slug) return;
  const wasChecking = S.checking;
  S.slug = slug;
  try {
    history.replaceState(null, "", `?a=${encodeURIComponent(slug)}`);
  } catch (err) {
  }
  if (S.back) S.back.assignment = null;
  supersede();
  S.listVersion += 1;
  S.acks = [];
  S.replace = null;
  S.presented = null;
  S.presentedFor = null;
  S.showAll = false;
  S.figOpen = false;
  if (!S.rows.length || S.paused || S.cantRun) {
    render();
    return;
  }
  if (!wasChecking) {
    requestCheck(T.live_checking);
    return;
  }
  Q.waiting = { kind: "check", purpose: "check", live: null };
  startWait();
  S.checking = true;
  render();
  pump();
}
function markNote(key, on) {
  if (!key || S.checking || Q.inflight && !S.stage2) return;
  if (on) {
    if (!S.acks.some((a) => sameKey(a, key))) S.acks.push({ id: key.id, subject: key.subject, file: key.file });
  } else S.acks = S.acks.filter((a) => !sameKey(a, key));
  S.presenting = true;
  Q.waiting = { kind: "present", purpose: on ? "mark" : "undo", focus: key, live: null };
  setBusy();
  pump();
}
const RESULT_STATE = { needed: "still-needed", notes: "notes", ready: "ready" };
function pageState() {
  if (S.cantRun) return "cant-run";
  if (S.paused) return "paused";
  if (!S.everReady || S.projPending) return "loading";
  if (!S.slug) return S.rows.length ? "files-no-assignment" : "no-assignment";
  if (S.checking) return "checking";
  if (S.rows.length && S.presented && S.presentedFor && S.presentedFor.listVersion === S.listVersion) return RESULT_STATE[S.presented.verdict.state];
  return "idle";
}
const complete = (p) => !!p && p.checklist.every((r) => r.state === "added");
const lastResultForSlug = () => S.lastForSlug && S.lastForSlug.slug === S.slug ? S.lastForSlug.presented : null;
function stepLooks(state) {
  switch (state) {
    case "loading":
      return S.slug ? ["done", "current", "upcoming"] : ["current", "upcoming", "upcoming"];
    case "idle":
      return ["done", "current", "upcoming"];
    case "checking":
      return ["done", complete(lastResultForSlug()) ? "done" : "current", "current"];
    case "still-needed":
      return ["done", "current", "current"];
    case "notes":
      return ["done", complete(S.presented) ? "done" : "current", "current"];
    case "ready":
      return ["done", "done", "current"];
    default:
      return ["current", "upcoming", "upcoming"];
  }
}
function renderSteps(state) {
  const looks = stepLooks(state);
  const current = looks[2] === "current" ? 2 : looks.indexOf("current");
  looks.forEach((look, i) => {
    const sec = $(`#step-${i + 1}`);
    sec.classList.toggle("is-current", look === "current");
    sec.classList.toggle("is-done", look === "done");
    sec.setAttribute("data-step", look);
    if (i === current) sec.setAttribute("aria-current", "step");
    else sec.removeAttribute("aria-current");
    $(".step-state", sec).textContent = look === "done" ? T.done : "";
  });
  $("#step-3").classList.toggle("is-quiet", ["loading", "idle", "no-assignment", "files-no-assignment", "paused", "cant-run"].includes(state));
}
function setBusy() {
  const s3 = $("#step-3");
  if (S.checking || S.presenting || S.stage2 || frames > 0) s3.setAttribute("aria-busy", "true");
  else s3.removeAttribute("aria-busy");
}
function renderBanners() {
  const want = [];
  if (S.updated) want.push("updated");
  if (S.paused) want.push("paused");
  else if (S.cantRun && !S.boot404) want.push("cantrun");
  const box = $("#banners");
  for (const b of $$(".banner", box)) if (!want.includes(b.getAttribute("data-banner"))) b.remove();
  for (const kind of want) {
    if ($(`.banner[data-banner="${kind}"]`, box)) continue;
    const spec = {
      updated: { icon: "info", role: "status", text: T.banner_updated },
      paused: { icon: "pause", role: "status", text: T.banner_paused },
      cantrun: { icon: "warn", role: null, text: T.banner_cantrun }
    }[kind];
    const p = h("p", null, spec.role ? "" : spec.text);
    const b = h("div", { class: `banner banner--${kind}`, role: spec.role, "data-banner": kind }, icon(spec.icon), p);
    if (kind === "updated") b.append(h("button", { type: "button", class: "btn btn-primary btn-sm", "data-action": "reload" }, T.reload));
    box.append(b);
    if (spec.role) later(() => {
      p.textContent = spec.text;
    });
  }
  box.hidden = !want.length;
}
function buildPicker() {
  const sel = $("#assignment");
  const ph = $("#opt-placeholder");
  ph.textContent = T.opt_placeholder;
  if (!S.proj) return;
  const weeks = [];
  for (const slug of S.proj.order) {
    const a = S.proj.assignments[slug];
    if (!a) continue;
    if (!weeks.length || weeks[weeks.length - 1][0] !== a.week) weeks.push([a.week, []]);
    weeks[weeks.length - 1][1].push(a);
  }
  for (const [week, list] of weeks) {
    const g = h("optgroup", { label: fmt("optgroup", { n: week }) });
    for (const a of list) g.append(h("option", { value: a.slug }, fmt("opt_label", { n: a.week, title: a.title })));
    sel.append(g);
  }
}
function renderPicker() {
  const sel = $("#assignment");
  const ph = $("#opt-placeholder");
  if (S.slug) {
    ph.hidden = true;
    sel.value = S.slug;
  } else {
    ph.hidden = false;
    ph.selected = true;
  }
  sel.classList.toggle("is-empty", !S.slug);
}
const PLAIN_ICON = { archive: "archive", drawing: "pdf", picture: "image" };
function checkRow(row, i, plain) {
  let mark;
  let cls = "";
  let said = "";
  let count = null;
  if (plain) mark = icon(PLAIN_ICON[row.slot] || "image");
  else if (row.state === "needed") {
    mark = icon("empty");
    cls = "is-needed";
    said = T.said_needed;
  } else if (row.count) {
    mark = icon(row.state === "part" ? "half" : "check");
    cls = row.state === "part" ? "is-part" : "is-added";
    count = [h("span", { class: "sr-only" }, T.count_sep), h("span", { class: "check-count" }, row.count, h("span", { class: "sr-only" }, T.count_added))];
  } else {
    mark = icon("check");
    cls = "is-added";
    said = T.said_added;
  }
  const label = h("p", null, h("span", { class: "sr-only" }, said), h("span", { class: "check-label" }, row.label), count);
  const hint = row.hint && row.hint.length ? h("p", { class: "check-hint", id: `hint-${i}` }, row.hint) : null;
  return h("li", { class: `check-row ${cls}`.trim(), "data-state": plain ? null : row.state }, h("span", { class: "check-mark" }, mark), h("div", null, label, hint));
}
const itemsCache = { sig: null, list: null, href: null, link: null, grid: null, main: null };
const FIG_SRC = /^fig\/[0-9a-f]{10}\.png$/;
const figCache = { slug: null, el: null, btn: null, label: null };
function figCrop(f) {
  const c = Array.isArray(f.crop) && f.crop.length === 4 && f.crop.every((v) => Number.isFinite(v)) ? f.crop : null;
  return c && c[2] > 0 && c[3] > 0 ? c : [0, 0, f.w, f.h];
}
function figureEl(a) {
  const f = a && a.figure;
  if (!f || typeof f.src !== "string" || !FIG_SRC.test(f.src)) {
    Object.assign(figCache, { slug: null, el: null, btn: null, label: null });
    return null;
  }
  if (figCache.slug !== a.slug || !figCache.el) {
    const [x, y, w, hgt] = figCrop(f);
    const pct = (n, d) => `${(100 * n / d).toFixed(4)}%`;
    const img = h("img", { class: "fig-img", id: "fig-img", src: new URL(f.src, BASE).href, alt: "", width: f.w, height: f.h, decoding: "async", draggable: "false" });
    const view = h("span", { class: "fig-view" }, img);
    for (const [k, v] of [
      ["--fig-ar", (w / hgt).toFixed(4)],
      ["--fig-cw", `${w}px`],
      ["--fig-iw", pct(f.w, w)],
      ["--fig-ih", pct(f.h, hgt)],
      ["--fig-ix", pct(-x, w)],
      ["--fig-iy", pct(-y, hgt)]
    ]) view.style.setProperty(k, v);
    const btn = h("button", { type: "button", class: "fig-btn", "data-action": "figure", "aria-expanded": "false", "aria-describedby": "fig-desc", draggable: "false" }, view);
    const label = String(f.label).split(/(\d+-\d+)/).map((t, i) => i % 2 ? h("span", { class: "fig-no" }, t) : t);
    const el = h(
      "figure",
      { class: "book-fig", "aria-labelledby": "fig-cap" },
      btn,
      h("figcaption", { class: "fig-cap", id: "fig-cap" }, fmtNodes("fig_caption", { label: h("span", null, ...label) })),
      h("span", { id: "fig-desc", hidden: true }, f.alt)
    );
    Object.assign(figCache, { slug: a.slug, el, btn, label: f.label });
  }
  setFigure(S.figOpen);
  return figCache.el;
}
function setFigure(open) {
  if (!figCache.btn) return;
  figCache.btn.setAttribute("aria-expanded", String(open));
  figCache.btn.setAttribute("aria-label", open ? fmt("fig_smaller", { label: figCache.label }) : fmt("fig_larger", { label: figCache.label }));
  figCache.el.classList.toggle("is-open", open);
  if (itemsCache.grid) itemsCache.grid.classList.toggle("is-fig-open", open);
}
function renderItems(state) {
  const box = $("#items");
  const a = S.slug && S.proj ? S.proj.assignments[S.slug] : null;
  const plain = state === "paused" || state === "cant-run";
  let shown = null;
  if (a && !plain) {
    if (["still-needed", "notes", "ready"].includes(state)) shown = S.presented;
    else if (state === "checking") shown = lastResultForSlug();
  }
  const src = !a ? null : shown ? shown.checklist.map((r) => ({ slot: r.slot, label: r.label_segments, hint: r.hint_segments, state: r.state, count: r.count, seg: true })) : a.items.map((it) => ({ slot: it.slot, label: it.label, hint: it.hint, state: "needed", count: null, seg: false }));
  const sig = JSON.stringify([S.slug, plain, src]);
  if (sig !== itemsCache.sig) {
    itemsCache.sig = sig;
    itemsCache.list = !a ? h("p", { class: "empty-line muted" }, T.pick_line) : h("ul", { class: `checklist${plain ? " plain" : ""}`, role: "list" }, src.map((r, i) => checkRow({
      slot: r.slot,
      state: r.state,
      count: r.count,
      label: r.seg ? segNodes(r.label) : uiNodes(r.label),
      hint: r.seg ? segNodes(r.hint) : uiNodes(r.hint)
    }, i, plain)));
  }
  const href = a ? assignmentHref() : null;
  if (href !== itemsCache.href) {
    itemsCache.href = href;
    itemsCache.link = href ? extLink(href, "canvas-link", T.canvas_full) : null;
  }
  const kids = [itemsCache.list, itemsCache.link].filter(Boolean);
  const fig = figureEl(a);
  if (!fig) {
    syncChildren(box, kids);
    return;
  }
  if (!itemsCache.grid) {
    itemsCache.grid = h("div", { class: "items-grid" });
    itemsCache.main = h("div", { class: "items-main" });
  }
  syncChildren(itemsCache.main, kids);
  syncChildren(itemsCache.grid, [itemsCache.main, fig]);
  itemsCache.grid.classList.toggle("is-fig-open", S.figOpen);
  syncChildren(box, [itemsCache.grid]);
}
function renderDrop(state) {
  const blocked2 = state === "paused" || state === "cant-run";
  $("#dropzone").classList.toggle("is-disabled", blocked2);
  $("#dropzone").classList.toggle("is-over", S.overlay && !blocked2);
  $("#dz-title").textContent = S.overlay && !blocked2 ? T.dz_over : T.dz_title;
  const btn = $("#choose-files");
  btn.disabled = blocked2;
  const hint = state === "loading" ? T.hint_loading : state === "paused" ? T.hint_paused : state === "cant-run" ? S.boot404 ? T.hint_boot404 : T.hint_cantrun : "";
  $("#dz-hint").textContent = hint;
  if (hint) btn.setAttribute("aria-describedby", "dz-hint");
  else btn.removeAttribute("aria-describedby");
}
const narrow = () => window.matchMedia("(max-width: 799.98px)").matches;
const hasResult = (state) => ["checking", "still-needed", "notes", "ready"].includes(state);
function renderStrip(state = pageState()) {
  const box = $("#jump-strip");
  box.replaceChildren();
  if (!hasResult(state) || !narrow()) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  if (state === "checking") {
    box.append(h("span", { class: "strip-head" }, T.checking_head));
    return;
  }
  const v = S.presented.verdict;
  const tone = v.state === "ready" ? "v-ready" : v.state === "needed" ? "v-needed" : "";
  box.append(
    h("span", { class: tone || null }, icon(VERDICT_ICON[v.icon] || "nc")),
    h("span", { class: "strip-head" }, v.head),
    h("span", { class: "sep", "aria-hidden": "true" }, "·"),
    h("a", { href: "#h-results", "data-jump": "" }, T.see_result)
  );
}
const TAG_WORDS = { not_read: "tag_not_read", duplicate: "tag_duplicate" };
const filesCache = { h3: null, ul: null, replace: null, replaceEl: null };
function fileRowEl(row, i, pf) {
  const kind = pf ? pf.kind : row.kind === "folder" ? "folder" : isArchiveRow(row) ? "archive" : "file";
  let rec = row.el;
  if (!rec) {
    const remove = h("button", { type: "button", class: "icon-btn", "data-action": "remove", "aria-label": fmt("remove", { file: row.name }) }, icon("x", 18));
    const li = h("li", { class: "file" }, h("div", { class: "file-row" }, h("span", { class: "file-name", translate: "no" }, row.name), remove));
    rec = { li, remove, sig: null };
    row.el = rec;
  }
  rec.li.setAttribute("data-kind", kind);
  rec.remove.setAttribute("data-row", String(i));
  const open = S.open.includes(row);
  const sig = JSON.stringify([i, pf ? [pf.n, pf.entries] : null]);
  if (sig !== rec.sig) {
    rec.sig = sig;
    for (const x of $$(".inside-btn, .contents", rec.li)) x.remove();
    if (pf && pf.n > 0) {
      const id = `inside-${i}`;
      rec.li.append(h(
        "button",
        { type: "button", class: "inside-btn", "data-action": "inside", "data-row": i, "aria-expanded": String(open), "aria-controls": id },
        icon("chev", 16),
        pf.n === 1 ? T.inside_one : fmt("inside_many", { n: pf.n }),
        h("span", { class: "sr-only" }, ` ${row.name}`)
      ));
      const shown = pf.n > 6 ? pf.entries.slice(0, 5) : pf.entries;
      const list = h(
        "ul",
        { class: "contents", id, role: "list", hidden: !open },
        shown.map((e) => h(
          "li",
          { class: "entry" },
          h("span", { class: "entry-name", translate: "no" }, e.name),
          e.tag && TAG_WORDS[e.tag] ? h("span", { class: "entry-tag" }, T[TAG_WORDS[e.tag]]) : null
        ))
      );
      if (pf.n > 6) list.append(h("li", { class: "entry-more" }, fmt("entry_more", { n: pf.n - 5 })));
      rec.li.append(list);
    }
  }
  return rec.li;
}
function renderFiles() {
  const box = $("#files");
  if (!S.rows.length) {
    box.hidden = true;
    box.replaceChildren();
    Object.assign(filesCache, { h3: null, ul: null, replace: null, replaceEl: null });
    return;
  }
  box.hidden = false;
  if (!filesCache.ul) {
    filesCache.h3 = h("h3", { class: "sr-only" }, T.files_h);
    filesCache.ul = h("ul", { class: "files", role: "list" });
  }
  if (S.replace !== filesCache.replace) {
    filesCache.replace = S.replace;
    filesCache.replaceEl = null;
    if (S.replace) {
      const msg = h("div", { class: "replace-msg" }, h("p", { id: "replace-text" }, fmtNodes("replaced", { old: fileSpan(S.replace.old), new: fileSpan(S.replace.neu) })));
      if (S.replace.undo) msg.append(h("button", { type: "button", class: "text-btn", "data-action": "undo-replace", "aria-describedby": "replace-text" }, T.undo));
      filesCache.replaceEl = msg;
    }
  }
  const fresh = S.presented && S.presentedFor && S.presentedFor.listVersion === S.listVersion && S.presented.files.length === S.rows.length;
  syncChildren(filesCache.ul, S.rows.map((r, i) => {
    if (fresh) r.pf = S.presented.files[i];
    return fileRowEl(r, i, fresh ? r.pf : S.checking ? r.pf || null : null);
  }));
  syncChildren(box, [filesCache.replaceEl, filesCache.h3, filesCache.ul].filter(Boolean));
}
let noteKeys = {};
function verdictEl(v) {
  const cls = v.state === "notes" ? `verdict--${v.severity}` : v.state === "needed" ? "verdict--needed" : "verdict--ready";
  const body = h("div", null, h("h3", null, v.head), v.lines.map((l) => h("p", { class: "verdict-line" }, l)));
  const href = assignmentHref();
  if (v.button && href) body.append(h("div", { class: "verdict-actions" }, extLink(href, `btn btn-${v.button}`, T.open_canvas)));
  return h("div", { class: `verdict ${cls}` }, h("span", { class: "verdict-icon", "data-icon": v.icon }, icon(VERDICT_ICON[v.icon] || "nc", 28)), body);
}
function checkingEl() {
  return h(
    "div",
    { class: "verdict verdict--checking" },
    h("span", { class: "verdict-icon", "data-icon": "clipboard" }, icon("checking", 28)),
    h("div", null, h("h3", null, T.checking_head), h("p", { class: "verdict-line" }, S.waitSlow ? T.checking_slow : T.checking_line), h("div", { class: "bar", "aria-hidden": "true" }))
  );
}
function noteLink(n) {
  const href = n.link ? howtoHref(n.link.anchor) : null;
  return href ? extLink(href, null, uiNodes(n.link.text)) : null;
}
function domKey(n, seen) {
  const k = fnv1a(noteKeyText(n));
  const c = (seen[k] || 0) + 1;
  seen[k] = c;
  return c === 1 ? k : `${k}-${c}`;
}
function noteEl(n, k, extra) {
  const marked = n.level === "marked";
  const tid = `nt-${k}`;
  let btn = null;
  if (marked) btn = h("button", { type: "button", class: "btn btn-secondary", id: `undo-${k}`, "data-action": "unmark", "data-key": k, "aria-describedby": tid }, T.undo);
  else if (n.can_mark) btn = h("button", { type: "button", class: "btn btn-secondary", id: `mark-${k}`, "data-action": "mark", "data-key": k, "aria-describedby": tid }, T.mark_ok);
  if (n.key) noteKeys[k] = n.key;
  const link = noteLink(n);
  return h(
    "li",
    Object.assign({ class: `note note--${marked ? "ok" : n.level}`, id: `note-${k}`, "data-check": n.id, "data-level": n.level }, extra),
    h("div", { class: "note-head" }, h("span", { class: "note-level" }, n.label)),
    h("p", { class: "note-text", id: tid }, segNodes(n.segments)),
    link || btn ? h("div", { class: "note-actions" }, link, btn) : null
  );
}
function tipEl(n, k) {
  return h(
    "li",
    { class: "tip", id: `note-${k}`, "data-check": n.id, "data-level": "tip" },
    icon("tip", 16),
    h("span", { class: "tip-label" }, n.label),
    " ",
    h("span", { class: "tip-text", id: `tt-${k}` }, segNodes(n.segments)),
    noteLink(n)
  );
}
const PART_RE = /\.sldprt$/i;
const listsPart = (p) => (p.files || []).some((f) => PART_RE.test(f.name) || (f.entries || []).some((e) => PART_RE.test(e.name)));
function resultEls(p) {
  noteKeys = {};
  const seen = {};
  const out = [verdictEl(p.verdict)];
  if (p.notes.length) {
    const shown = S.showAll ? p.notes : p.notes.slice(0, 5);
    out.push(h("ul", { class: "notes", role: "list" }, shown.map((n, i) => noteEl(n, domKey(n, seen), i >= 5 ? { tabindex: "-1" } : null))));
    if (p.notes.length > 5 && !S.showAll) {
      const more = p.notes.length - 5;
      out.push(h("button", { type: "button", class: "btn btn-secondary more-btn", "data-action": "more" }, more === 1 ? T.more_one : fmt("more_many", { n: more })));
    }
    if (!S.showAll) p.notes.slice(5).forEach((n) => domKey(n, seen));
  }
  if (p.tips.length) out.push(h("ul", { class: "tips", role: "list" }, p.tips.map((n) => tipEl(n, domKey(n, seen)))));
  if (p.marked.length) out.push(h("ul", { class: "notes", role: "list" }, p.marked.map((n) => noteEl(n, domKey(n, seen)))));
  if (S.stage2 && listsPart(p)) out.push(h("p", { class: "parts-wait" }, T.still_checking));
  const det = h(
    "details",
    { class: "looks", id: "looks", open: S.looksOpen },
    h("summary", null, icon("chev", 16), T.looks_summary),
    h("div", { class: "looks-body" }, h("p", null, p.looks_intro), h("ul", { class: "bullets" }, p.looks.map((t) => h("li", null, t))))
  );
  det.addEventListener("toggle", () => {
    S.looksOpen = det.open;
  });
  out.push(h("div", { class: "step3-foot" }, det, h("button", { type: "button", class: "text-btn small", "data-action": "start-over" }, T.start_over)));
  return out;
}
function renderResults(state) {
  const box = $("#results");
  let kids;
  if (state === "paused" || state === "cant-run") kids = [h("p", { class: "blocked-msg" }, icon(state === "paused" ? "pause" : "warn"), h("span", null, T.blocked))];
  else if (state === "loading") kids = [h("div", { class: "loading-line" }, h("p", { class: "placeholder" }, T.getting_ready), h("div", { class: "bar", "aria-hidden": "true" }))];
  else if (state === "idle" || state === "no-assignment") kids = [h("p", { class: "placeholder" }, T.result_here)];
  else if (state === "files-no-assignment") kids = [h("p", { class: "placeholder" }, T.pick_to_check)];
  else if (state === "checking") kids = [checkingEl()];
  else kids = resultEls(S.presented);
  box.replaceChildren(...kids);
  const s3 = $("#step-3");
  s3.setAttribute("data-state", state);
  if (state === "notes") s3.setAttribute("data-severity", S.presented.verdict.severity);
  else s3.removeAttribute("data-severity");
  if (state === "notes" || state === "still-needed") s3.setAttribute("data-n", String(S.presented.verdict.n));
  else s3.removeAttribute("data-n");
  S.run += 1;
  s3.setAttribute("data-run", String(S.run));
}
function renderHeader() {
  const a = $("#howto-link");
  const href = howtoHref(null);
  if (href) {
    a.setAttribute("href", href);
    a.hidden = false;
  } else {
    a.removeAttribute("href");
    a.hidden = true;
  }
}
function render() {
  const state = pageState();
  renderHeader();
  renderBanners();
  renderPicker();
  renderItems(state);
  renderDrop(state);
  renderStrip(state);
  renderFiles();
  renderResults(state);
  renderSteps(state);
  setBusy();
}
function draw(presented, inf, early = false) {
  const keep = inf.drawn && inf.purpose === "check" ? focusedInResults() : null;
  S.presented = presented;
  S.presentedFor = { slug: inf.slug, listVersion: inf.listVersion };
  S.lastForSlug = { slug: inf.slug, presented };
  if (!early) S.acks = S.acks.filter((a) => presented.marked.some((m) => sameKey(m.key, a)));
  S.checking = false;
  S.presenting = false;
  S.waitSlow = false;
  Q.slowAt = 0;
  if (inf.kind === "check" && inf.purpose === "check" && !inf.drawn) S.showAll = false;
  render();
  if (keep) keep();
  try {
    if (!inf.drawn) performance.mark("precheck:check");
    if (!early && (presented.stages || []).includes(2)) performance.mark("precheck:parts");
  } catch (err) {
  }
  inf.drawn = true;
  const v = presented.verdict;
  if (inf.purpose === "mark") {
    announce(`${T.live_marked} ${v.state === "ready" ? v.live : `${v.head}.`}`);
    focusNoteButton(inf.focus, "unmark");
  } else if (inf.purpose === "undo") {
    announce(`${T.live_moved_back} ${v.head}.`);
    focusNoteButton(inf.focus, "mark");
  } else if (v.live !== inf.said) announce(v.live);
  inf.said = v.live;
}
function focusedInResults() {
  const el = document.activeElement;
  const box = $("#results");
  if (!el || el === document.body || !box.contains(el)) return null;
  let sel = null;
  if (el.id) sel = `#${CSS.escape(el.id)}`;
  else if (el.getAttribute("data-action")) sel = `#results [data-action="${el.getAttribute("data-action")}"]`;
  else if (el.closest("#looks")) sel = "#looks > summary";
  else if (el.closest(".verdict-actions")) sel = "#results .verdict-actions a";
  if (!sel) return null;
  return () => {
    const t = $(sel);
    if (t) t.focus({ preventScroll: true });
  };
}
function focusNoteButton(key, action) {
  for (const [k, nk] of Object.entries(noteKeys)) {
    if (!sameKey(nk, key)) continue;
    const b = document.getElementById(`${action === "unmark" ? "undo" : "mark"}-${k}`);
    if (b) {
      focusInView(b);
      return;
    }
  }
}
function focusInView(el) {
  el.focus({ preventScroll: true });
  const vh = window.innerHeight;
  const r = el.getBoundingClientRect();
  if (r.top < 0 || r.bottom > vh) el.scrollIntoView({ block: "nearest" });
  const v = $(".verdict");
  if (!v) return;
  const top = v.getBoundingClientRect().top;
  const bottom = el.getBoundingClientRect().bottom;
  if (top < 0 && bottom - top + 32 <= vh) window.scrollBy(0, top - 16);
}
let frames = 0;
function later(fn) {
  frames += 1;
  setBusy();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    frames -= 1;
    fn();
    setBusy();
  }));
}
const liveQueue = [];
let liveOn = false;
let liveGen = 0;
function announce(msg) {
  if (!msg) return;
  liveQueue.push(msg);
  if (!liveOn) liveNext();
}
function liveNext() {
  if (!liveQueue.length) {
    liveOn = false;
    return;
  }
  liveOn = true;
  const gen = liveGen;
  const msg = liveQueue.shift();
  const live = $("#live");
  live.textContent = "";
  later(() => {
    if (gen !== liveGen) return;
    live.textContent = msg;
    later(() => {
      if (gen === liveGen) liveNext();
    });
  });
}
function silence() {
  liveGen += 1;
  liveQueue.length = 0;
  liveOn = false;
}
const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function setAbout(open) {
  const btn = $("#about-btn");
  const panel = $("#about");
  btn.setAttribute("aria-expanded", String(open));
  panel.hidden = !open;
  if (!open) return;
  const over = panel.getBoundingClientRect().bottom + 16 - window.innerHeight;
  const room = btn.getBoundingClientRect().top - 16;
  const by = Math.min(over, room);
  if (by > 0) window.scrollBy({ top: by, behavior: reduceMotion() ? "auto" : "smooth" });
}
function jumpToResults() {
  const hd = $("#h-results");
  hd.focus({ preventScroll: true });
  hd.scrollIntoView({ block: "start", behavior: reduceMotion() ? "auto" : "smooth" });
}
function setOverlay(on) {
  if (S.overlay === !!on) return;
  S.overlay = !!on;
  $("#drop-overlay").hidden = !S.overlay;
  renderDrop(pageState());
}
const blocked = () => S.paused || S.cantRun;
const fileInput = $("#file-input");
function onClick(e) {
  const t = e.target.closest("[data-jump], [data-action]");
  if (!t) return;
  if (t.hasAttribute("data-jump")) {
    e.preventDefault();
    jumpToResults();
    return;
  }
  switch (t.getAttribute("data-action")) {
    case "remove":
      removeRow(Number(t.getAttribute("data-row")));
      break;
    case "inside": {
      const row = S.rows[Number(t.getAttribute("data-row"))];
      if (!row) break;
      S.open = S.open.includes(row) ? S.open.filter((x) => x !== row) : S.open.concat([row]);
      const open = S.open.includes(row);
      t.setAttribute("aria-expanded", String(open));
      const list = document.getElementById(t.getAttribute("aria-controls"));
      if (list) list.hidden = !open;
      break;
    }
    case "figure":
      S.figOpen = !S.figOpen;
      setFigure(S.figOpen);
      break;
    case "undo-replace":
      undoReplace();
      break;
    case "start-over":
      startOver();
      break;
    case "more": {
      S.showAll = true;
      renderResults(pageState());
      const sixth = $$("#results ul.notes")[0];
      const li = sixth && sixth.children[5];
      if (li) li.focus();
      break;
    }
    case "mark":
      markNote(noteKeys[t.getAttribute("data-key")], true);
      break;
    case "unmark":
      markNote(noteKeys[t.getAttribute("data-key")], false);
      break;
    case "about":
      setAbout(t.getAttribute("aria-expanded") !== "true");
      break;
    case "reload":
      location.reload();
      break;
    default:
      break;
  }
}
function wire() {
  document.addEventListener("click", onClick);
  $("#choose-files").addEventListener("click", () => {
    fileInput.click();
  });
  fileInput.addEventListener("change", () => {
    const items = Array.from(fileInput.files || [], (file) => ({ file }));
    fileInput.value = "";
    enqueueIntake(items);
  });
  $("#assignment").addEventListener("change", (e) => pickAssignment(e.target.value));
  let depth = 0;
  let inPage = false;
  document.addEventListener("dragstart", () => {
    inPage = true;
  });
  document.addEventListener("dragend", () => {
    inPage = false;
  });
  document.addEventListener("pointerdown", () => {
    inPage = false;
  }, true);
  const carriesFiles = (e) => !inPage && !!(e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files"));
  document.addEventListener("dragenter", (e) => {
    if (!carriesFiles(e)) return;
    e.preventDefault();
    depth += 1;
    if (!blocked()) setOverlay(true);
  });
  document.addEventListener("dragover", (e) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = carriesFiles(e) && !blocked() ? "copy" : "none";
  });
  document.addEventListener("dragleave", (e) => {
    if (!carriesFiles(e)) return;
    depth = Math.max(0, depth - 1);
    if (depth === 0) setOverlay(false);
  });
  document.addEventListener("drop", (e) => {
    e.preventDefault();
    depth = 0;
    setOverlay(false);
    const fromPage = inPage;
    inPage = false;
    if (fromPage || !carriesFiles(e) || blocked()) return;
    enqueueIntake(grabItems(e.dataTransfer));
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (S.overlay) {
      depth = 0;
      setOverlay(false);
      return;
    }
    if (!$("#about").hidden && e.target.closest && e.target.closest("#about, #about-btn")) {
      setAbout(false);
      $("#about-btn").focus();
    }
  });
  $("#drop-overlay").addEventListener("pointerdown", () => {
    depth = 0;
    setOverlay(false);
  });
  window.matchMedia("(max-width: 799.98px)").addEventListener("change", () => renderStrip());
  window.addEventListener("pagehide", () => {
    supersede(false);
    stopWorker();
    S.rows = [];
    S.acks = [];
    S.replace = null;
    S.presented = null;
    S.presentedFor = null;
    S.lastForSlug = null;
    S.open = [];
    S.listVersion += 1;
    Object.assign(filesCache, { h3: null, ul: null, replace: null, replaceEl: null });
    noteKeys = {};
    $("#live").textContent = "";
    fileInput.value = "";
    render();
  });
  window.addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    render();
    if (!blocked()) startWorker(false);
  });
}
async function init() {
  const wanted = readParams();
  wire();
  if (!canRun()) S.cantRun = true;
  render();
  const projection = fetchProjection().then((p) => {
    S.proj = p;
    S.projPending = false;
    buildPicker();
    if (p && typeof wanted === "string" && p.order.includes(wanted)) S.slug = wanted;
    if (!S.cantRun && !S.paused && S.slug && S.rows.length && !S.checking) requestCheck(T.live_checking);
    else render();
  });
  if (!S.cantRun) {
    await fetchVersion();
    if (S.flags.paused) {
      S.paused = true;
      render();
    } else startWorker(false);
  }
  await projection;
}
init();
