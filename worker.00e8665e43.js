const PY_BOOT = [
  "import sys, importlib, sysconfig",
  "sys.dont_write_bytecode = True",
  "sys.path.insert(0, '/engine')",
  "importlib.invalidate_caches()",
  "import present",
  "_site_packages = sysconfig.get_paths()['purelib']"
].join("\n");
const PY_FIND_PYPDF = "import importlib, importlib.util\nimportlib.invalidate_caches()\nimportlib.util.find_spec('pypdf') is not None";
const PY_FIND_NUMPY = "import importlib, importlib.util\nimportlib.invalidate_caches()\nimportlib.util.find_spec('numpy') is not None";
const PY_CLEAN = (root) => `import shutil
shutil.rmtree(${JSON.stringify(root)}, ignore_errors=True)`;
let py = null;
let present = null;
let notes = null;
let sitePackages = null;
let base = "";
let assets = null;
let build = "";
let booted = false;
let pypdfLoaded = false;
let numpyState = null;
let last = null;
let progressRun = 0;
let chain = Promise.resolve();
let newestCheck = 0;
const post = (m) => self.postMessage(m);
const quiet = () => {
};
function nameOf(err) {
  if (err && typeof err.type === "string" && err.type) return err.type;
  if (err && typeof err.name === "string" && err.name) return err.name;
  return "Error";
}
function heapMB() {
  try {
    const m = py && py._module;
    const heap = m && (m.HEAPU8 || m.HEAP8);
    return heap ? Math.round(heap.byteLength / 1048576 * 10) / 10 : null;
  } catch (err) {
    return null;
  }
}
async function statusOf(url) {
  try {
    const r = await fetch(url, { cache: "no-store" });
    return r.ok ? null : r.status;
  } catch (err) {
    return null;
  }
}
class BootFailure extends Error {
  constructor(status, name) {
    super("boot");
    this.status = status;
    this.failName = name;
  }
}
async function fetchBytes(url) {
  let r;
  try {
    r = await fetch(url);
  } catch (err) {
    throw new BootFailure(null, nameOf(err));
  }
  if (!r.ok) throw new BootFailure(r.status, "HTTPError");
  return new Uint8Array(await r.arrayBuffer());
}
async function boot(m) {
  if (booted) return;
  booted = true;
  base = m.base;
  assets = m.assets;
  build = m.build;
  const t0 = performance.now();
  try {
    const indexURL = new URL(assets.pyodide, base).href;
    const loader = new URL("pyodide.mjs", indexURL).href;
    let mod;
    try {
      mod = await import(loader);
    } catch (err) {
      throw new BootFailure(await statusOf(loader), nameOf(err));
    }
    try {
      py = await mod.loadPyodide({ indexURL, packageBaseUrl: indexURL, stdout: quiet, stderr: quiet });
    } catch (err) {
      throw new BootFailure(null, nameOf(err));
    }
    post({ type: "boot", phase: "runtime", ms: Math.round(performance.now() - t0) });
    const zip = await fetchBytes(new URL(assets.engine, base).href);
    py.unpackArchive(zip, "zip", { extractDir: "/engine" });
    py.runPython(PY_BOOT);
    present = py.pyimport("present");
    sitePackages = py.globals.get("_site_packages");
    notes = JSON.parse(py.FS.readFile("/engine/notes_student.json", { encoding: "utf8" }));
    post({ type: "boot", phase: "engine", ms: Math.round(performance.now() - t0) });
    post({ type: "boot", phase: "ready", ms: Math.round(performance.now() - t0) });
  } catch (err) {
    const f = err instanceof BootFailure ? err : new BootFailure(null, nameOf(err));
    post({ type: "fatal", phase: "boot", status: f.status, name: f.failName });
  }
}
function hex(buf) {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}
async function loadPypdf(run) {
  post({ type: "lazy", run, phase: "start" });
  let ok = false;
  let status = null;
  try {
    const r = await fetch(new URL(assets.pypdf, base).href);
    if (r.ok) {
      const buf = await r.arrayBuffer();
      if (hex(await crypto.subtle.digest("SHA-256", buf)) === assets.pypdf_sha256) {
        py.unpackArchive(new Uint8Array(buf), "wheel", { extractDir: sitePackages });
        ok = py.runPython(PY_FIND_PYPDF) === true;
      }
    } else status = r.status;
  } catch (err) {
    ok = false;
  }
  pypdfLoaded = ok;
  post({ type: "lazy", run, phase: "done", status });
  return ok;
}
function startNumpy(run) {
  post({ type: "lazy", run, phase: "start", pkg: "numpy" });
  if (numpyState) return numpyState;
  const loading = (async () => {
    let ok = false;
    try {
      await py.loadPackage("numpy", { messageCallback: quiet, errorCallback: quiet, checkIntegrity: true });
      ok = py.runPython(PY_FIND_NUMPY) === true;
    } catch (err) {
      ok = false;
    }
    numpyState = ok;
    const status = ok || !assets.numpy ? null : await statusOf(new URL(assets.numpy, base).href);
    return { ok, status };
  })();
  numpyState = loading;
  return loading;
}
function onFile(i) {
  post({ type: "progress", run: progressRun, file: Number(i) });
}
function safeName(name) {
  const s = String(name).replace(/[\u0000-\u001f\u007f/\\]/g, "_");
  return s === "" || s === "." || s === ".." ? "_" : s;
}
function writeUploads(root, uploads, bytes) {
  const out = uploads.map((u) => Object.assign({}, u, { path: null }));
  for (let i = 0; i < out.length; i += 1) {
    if (out[i].status !== "ok" || !bytes[i]) continue;
    const dir = `${root}/in/${i}`;
    py.FS.mkdirTree(dir);
    const path = `${dir}/${safeName(out[i].name)}`;
    py.FS.writeFile(path, bytes[i]);
    out[i].path = path;
  }
  return out;
}
function runOnce(request, bytes, run, kw) {
  const root = `/work/${run}`;
  py.runPython(PY_CLEAN(root));
  const uploads = writeUploads(root, request.uploads, bytes);
  const req = Object.assign({}, request, { uploads, notes, build });
  progressRun = run;
  const args = { root, keep: false, on_file: onFile };
  let list = null;
  if (kw.stages) {
    list = py.toPy(kw.stages);
    args.stages = list;
  }
  if ("numpy" in kw) args.numpy = kw.numpy;
  try {
    const out = present.run_json.callKwargs(JSON.stringify(req), args);
    return { out, req };
  } finally {
    if (list) list.destroy();
  }
}
async function onePass(request, bytes, run, kw, pdf) {
  let { out, req } = runOnce(request, bytes, run, kw);
  let parsed = JSON.parse(out);
  const needsPdf = (parsed.result.not_checked || []).some((x) => x.family === "pdf" && x.why === "dependency");
  if (needsPdf && !pypdfLoaded && !pdf.tried) {
    pdf.tried = true;
    if (await loadPypdf(run)) {
      ({ out, req } = runOnce(request, bytes, run, kw));
      parsed = JSON.parse(out);
    }
  }
  return { out, req, presented: parsed.presented };
}
function stagesOf(request) {
  if (!present.stages_json) return [1];
  const s = JSON.parse(present.stages_json(JSON.stringify({ assignment: request.assignment, flags: request.flags })));
  return Array.isArray(s) ? s : [1];
}
async function check(m) {
  const { run, request } = m;
  const bytes = (m.bytes || []).map((b) => b ? new Uint8Array(b) : null);
  const mayLoad = m.pypdf !== false;
  let phase = "check";
  try {
    const pdf = { tried: !mayLoad };
    if (mayLoad && !pypdfLoaded && request.uploads.some((u) => /\.pdf$/i.test(u.name))) {
      pdf.tried = true;
      await loadPypdf(run);
    }
    let done;
    if (!stagesOf(request).some((s) => s > 1)) {
      done = await onePass(request, bytes, run, {}, pdf);
    } else if (m.numpy === false || numpyState === false) {
      done = await onePass(request, bytes, run, { numpy: false }, pdf);
    } else {
      const loading = numpyState === true ? null : startNumpy(run);
      const first = await onePass(request, bytes, run, { stages: [1] }, pdf);
      post({ type: "result", run, presented: first.presented, heap_mb: heapMB(), pending: [2] });
      phase = "parts";
      if (loading) {
        loading.then((got) => {
          chain = chain.then(() => stage2(run, request, bytes, pdf, got)).catch(quiet);
        });
        return;
      }
      done = await onePass(request, bytes, run, { numpy: null }, pdf);
    }
    finish(run, bytes, done);
  } catch (err) {
    failed(run, bytes, phase, err);
  }
}
async function stage2(run, request, bytes, pdf, got) {
  if (run !== newestCheck) {
    bytes.fill(null);
    return;
  }
  post({ type: "lazy", run, phase: "done", pkg: "numpy", status: got.status });
  try {
    finish(run, bytes, await onePass(request, bytes, run, { numpy: numpyState === true ? null : false }, pdf));
  } catch (err) {
    failed(run, bytes, "parts", err);
  }
}
function finish(run, bytes, done) {
  bytes.fill(null);
  last = { out: done.out, request: done.req };
  post({ type: "result", run, presented: done.presented, heap_mb: heapMB(), pending: [] });
}
function failed(run, bytes, phase, err) {
  bytes.fill(null);
  last = null;
  try {
    py.runPython(PY_CLEAN(`/work/${run}`));
  } catch (e) {
  }
  post({ type: "error", run, phase, name: nameOf(err) });
}
function presentAgain(m) {
  const { run } = m;
  try {
    if (!last) throw new Error("no result");
    const req = Object.assign({}, last.request, { acknowledged: m.acknowledged || [] });
    const out = present.present_json(last.out, JSON.stringify(req));
    last = { out: last.out, request: req };
    post({ type: "result", run, presented: JSON.parse(out), heap_mb: heapMB(), pending: [] });
  } catch (err) {
    post({ type: "error", run, phase: "present", name: nameOf(err) });
  }
}
async function handle(m) {
  if (!m || typeof m !== "object") return;
  if (m.type === "init") return boot(m);
  if (!present) return;
  if (m.type === "check") return check(m);
  if (m.type === "present") return presentAgain(m);
}
self.onmessage = (e) => {
  if (e.data && e.data.type === "check") newestCheck = e.data.run;
  chain = chain.then(() => handle(e.data)).catch(quiet);
};
