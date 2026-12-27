const $ = (id) => document.getElementById(id);
const COLORS = { scatter: "#6366f1", halo: "#f59e0b", compute: "#10b981", gather: "#f43f5e" };
const PROC_COLORS = ["#6366f1", "#22d3ee", "#10b981", "#f59e0b", "#f43f5e", "#a855f7", "#3b82f6", "#ec4899"];
const HALO = { grayscale: false, brightness: false, blur: true, sharpen: true, edge: true };
const ICONS = {
  grayscale: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 3v18" /><path d="M12 3a9 9 0 010 18z" fill="currentColor"/></svg>',
  brightness: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  blur: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.5" opacity=".55"/><circle cx="12" cy="12" r="10" opacity=".25"/></svg>',
  sharpen: '<svg viewBox="0 0 24 24"><path d="M12 2l3 7h7l-5.5 4.5L18.5 21 12 16.5 5.5 21l2-7.5L2 9h7z"/></svg>',
  edge: '<svg viewBox="0 0 24 24"><path d="M3 17l5-6 4 4 4-6 5 8"/><path d="M3 21h18" opacity=".5"/></svg>',
};

const state = { img: null, size: "medium", filter: "grayscale", procs: 4, amount: 50 };

/* ---------- helpers ---------- */
const fmt = (s) => (s < 1 ? `${(s * 1000).toFixed(0)} ms` : `${s.toFixed(2)} s`);

async function post(url, body) {
  const res = await fetch(url, body instanceof FormData
    ? { method: "POST", body }
    : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  const data = await res.json();
  if (!res.ok || data.error) {
    const err = new Error(data.error || res.statusText);
    err.code = data.code;
    throw err;
  }
  return data;
}

// If the server lost the image, send it again and retry once
async function postImage(url, extra) {
  try {
    return await post(url, request(extra));
  } catch (e) {
    if (e.code !== "IMAGE_MISSING") throw e;
    await restoreImage();
    return await post(url, request(extra));
  }
}

async function restoreImage() {
  if (state.file) {
    const fd = new FormData();
    fd.append("image", state.file);
    setImage(await post("/api/upload", fd), state.file.name, state.file);
  } else {
    setImage(await post("/api/sample"), "badshahi_mosque.jpg");
  }
}

function step(label) {
  const li = document.createElement("li");
  li.className = "run";
  li.innerHTML = `<span>${label}</span>`;
  $("steps").appendChild(li);
  return li;
}
function stepDone(li, value) {
  li.className = "";
  li.innerHTML += `<b>${value}</b>`;
}

function busy(on) {
  ["runBtn", "benchBtn"].forEach((id) => ($(id).disabled = on));
}

function segment(id, key, cast = (v) => v) {
  $(id).querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      $(id).querySelectorAll("button").forEach((x) => x.classList.remove("on"));
      b.classList.add("on");
      state[key] = cast(b.dataset.v);
    })
  );
}

/* ---------- image ---------- */
function setImage(data, name, file = null) {
  state.img = data;
  state.file = file;
  $("thumb").src = data.url;
  $("drop").classList.add("has");
  $("imgMeta").textContent = `${name} · ${data.width} × ${data.height}`;
}

async function upload(file) {
  const fd = new FormData();
  fd.append("image", file);
  try { setImage(await post("/api/upload", fd), file.name, file); }
  catch (e) { alert(e.message); }
}

$("file").addEventListener("change", (e) => e.target.files[0] && upload(e.target.files[0]));
$("drop").addEventListener("dragover", (e) => { e.preventDefault(); $("drop").classList.add("over"); });
$("drop").addEventListener("dragleave", () => $("drop").classList.remove("over"));
$("drop").addEventListener("drop", (e) => {
  e.preventDefault();
  $("drop").classList.remove("over");
  if (e.dataTransfer.files[0]) upload(e.dataTransfer.files[0]);
});
$("sampleBtn").addEventListener("click", async () => setImage(await post("/api/sample"), "badshahi_mosque.jpg"));

/* ---------- controls ---------- */
Object.keys(ICONS).forEach((name) => {
  const b = document.createElement("button");
  b.className = "ftile" + (name === state.filter ? " on" : "");
  b.innerHTML = `${ICONS[name]}<span>${name[0].toUpperCase() + name.slice(1)}</span>`;
  b.addEventListener("click", () => {
    document.querySelectorAll(".ftile").forEach((x) => x.classList.remove("on"));
    b.classList.add("on");
    state.filter = name;
    $("amountBox").hidden = name !== "brightness";
  });
  $("filterGrid").appendChild(b);
});
$("amount").addEventListener("input", (e) => {
  state.amount = +e.target.value;
  $("amountVal").textContent = (state.amount > 0 ? "+" : "") + state.amount;
});
segment("sizeSeg", "size");
segment("procSeg", "procs", Number);

/* ---------- before / after viewer ---------- */
function showViewer(before, after, w, h) {
  const t = Date.now();
  $("imgBefore").src = `${before}?t=${t}`;
  $("imgAfter").src = `${after}?t=${t}`;
  $("viewer").style.aspectRatio = `${w} / ${h}`;
  $("viewer").classList.add("ready");
  moveDivider(50);
}
function moveDivider(pct) {
  pct = Math.max(0, Math.min(100, pct));
  $("beforeWrap").style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
  $("divider").style.left = `${pct}%`;
}
let dragging = false;
$("viewer").addEventListener("pointerdown", (e) => { dragging = true; drag(e); });
window.addEventListener("pointerup", () => (dragging = false));
window.addEventListener("pointermove", (e) => dragging && drag(e));
function drag(e) {
  const r = $("viewer").getBoundingClientRect();
  moveDivider(((e.clientX - r.left) / r.width) * 100);
}

/* ---------- result panels ---------- */
function showStats(tSeq, par) {
  const speed = tSeq / par.total;
  $("sSeq").textContent = fmt(tSeq);
  $("sPar").textContent = fmt(par.total);
  $("sParSub").textContent = `${par.procs} process${par.procs > 1 ? "es" : ""}`;
  $("sSpeed").textContent = `${speed.toFixed(2)}×`;
  $("sEff").textContent = `${((speed / par.procs) * 100).toFixed(0)}%`;
  const badge = $("checkBadge");
  badge.hidden = par.identical === null;
  badge.className = "badge" + (par.identical ? "" : " bad");
  badge.textContent = par.identical ? "✓ Identical to sequential" : "✗ Differs from sequential";
}

function showSplit(rows, procs) {
  const base = Math.floor(rows / procs), extra = rows % procs;
  let start = 0, html = "";
  for (let r = 0; r < procs; r++) {
    const n = base + (r < extra ? 1 : 0);
    html += `<div class="strip"><b>P${r}</b><i style="background:${PROC_COLORS[r % 8]}"></i>` +
            `<em>${start}–${start + n - 1}</em></div>`;
    start += n;
  }
  $("split").innerHTML = html;
  $("splitInfo").textContent = `${rows} rows · Scatterv`;
}

function showBreakdown(par) {
  const parts = ["scatter", "halo", "compute", "gather"].filter((k) => k !== "halo" || HALO[state.filter]);
  const total = parts.reduce((s, k) => s + par[k], 0);
  $("bdBar").innerHTML = parts.map((k) =>
    `<div style="width:${(par[k] / total) * 100}%;background:${COLORS[k]}" title="${k}"></div>`).join("");
  $("bdLegend").innerHTML = parts.map((k) =>
    `<div><i style="background:${COLORS[k]}"></i>${k[0].toUpperCase() + k.slice(1)}<b>${fmt(par[k])}</b></div>`).join("");
  $("bdTotal").textContent = `${par.procs} processes · ${fmt(par.total)}`;
}

/* ---------- charts (plain SVG) ---------- */
function chart(el, labels, values, { type = "bar", color, ref, refLabel, ideal, unit = "" }) {
  const W = 320, H = 200, L = 38, B = 26, T = 12, R = 10;
  const raw = Math.max(...values, ref || 0, ...(ideal || [])) * 1.12 || 1;
  const p = 10 ** Math.floor(Math.log10(raw / 4));
  const stepV = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s * 4 >= raw);
  const max = stepV * 4;
  const x = (i) => L + ((W - L - R) / labels.length) * (i + 0.5);
  const y = (v) => H - B - (v / max) * (H - B - T);
  const bw = ((W - L - R) / labels.length) * 0.5;
  let s = `<svg viewBox="0 0 ${W} ${H}">`;
  for (let k = 0; k <= 4; k++) {
    const v = (max / 4) * k;
    s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#222a40"/>` +
         `<text x="${L - 6}" y="${y(v) + 4}" fill="#8b93ab" font-size="10" text-anchor="end">${+v.toFixed(2)}</text>`;
  }
  labels.forEach((l, i) => (s += `<text x="${x(i)}" y="${H - 8}" fill="#8b93ab" font-size="11" text-anchor="middle">${l}</text>`));
  if (ref) {
    s += `<line x1="${L}" x2="${W - R}" y1="${y(ref)}" y2="${y(ref)}" stroke="#8b93ab" stroke-dasharray="4 4"/>` +
         `<text x="${W - R}" y="${y(ref) - 5}" fill="#8b93ab" font-size="10" text-anchor="end">${refLabel}</text>`;
  }
  if (ideal) {
    s += `<polyline fill="none" stroke="#8b93ab" stroke-dasharray="4 4" points="${ideal.map((v, i) => `${x(i)},${y(v)}`).join(" ")}"/>`;
  }
  if (type === "bar") {
    values.forEach((v, i) => {
      s += `<rect x="${x(i) - bw / 2}" y="${y(v)}" width="${bw}" height="${H - B - y(v)}" rx="5" fill="${color}"/>` +
           `<text x="${x(i)}" y="${y(v) - 5}" fill="#e7eaf3" font-size="10.5" font-weight="600" text-anchor="middle">${v.toFixed(v < 10 ? 2 : 0)}${unit}</text>`;
    });
  } else {
    s += `<polyline fill="none" stroke="${color}" stroke-width="3" points="${values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}"/>`;
    values.forEach((v, i) => {
      s += `<circle cx="${x(i)}" cy="${y(v)}" r="5" fill="${color}" stroke="#141a2c" stroke-width="2"/>` +
           `<text x="${x(i)}" y="${y(v) - 10}" fill="#e7eaf3" font-size="10.5" font-weight="600" text-anchor="middle">${v.toFixed(2)}×</text>`;
    });
  }
  el.innerHTML = s + "</svg>";
}

function showBenchmark(tSeq, runs) {
  const labels = runs.map((r) => r.procs);
  const speed = runs.map((r) => tSeq / r.total);
  const eff = speed.map((s, i) => (s / runs[i].procs) * 100);
  chart($("chartTime"), labels, runs.map((r) => r.total), { color: "#6366f1", ref: tSeq, refLabel: "sequential" });
  chart($("chartSpeed"), labels, speed, { type: "line", color: "#22d3ee", ideal: labels.map(Number) });
  chart($("chartEff"), labels, eff, { color: "#10b981", unit: "%" });

  const best = speed.indexOf(Math.max(...speed));
  $("benchTable").innerHTML =
    "<tr><th>Processes</th><th>Time</th><th>Speedup</th><th>Efficiency</th><th>Compute</th><th>Communication</th></tr>" +
    `<tr><td>Sequential</td><td>${fmt(tSeq)}</td><td>1.00×</td><td>100%</td><td>${fmt(tSeq)}</td><td>–</td></tr>` +
    runs.map((r, i) =>
      `<tr class="${i === best ? "best" : ""}"><td>${r.procs}</td><td>${fmt(r.total)}</td><td>${speed[i].toFixed(2)}×</td>` +
      `<td>${eff[i].toFixed(0)}%</td><td>${fmt(r.compute)}</td><td>${fmt(r.scatter + r.halo + r.gather)}</td></tr>`).join("");
  $("benchInfo").textContent = `${state.filter} · best: ${runs[best].procs} processes (${speed[best].toFixed(2)}×)`;
  $("benchCard").hidden = false;
  return best;
}

/* ---------- actions ---------- */
function request(extra) {
  return { id: state.img.id, size: state.size, filter: state.filter, amount: state.amount, ...extra };
}

async function runSequential() {
  const s = step("Sequential · 1 process");
  const seq = await postImage("/api/sequential");
  stepDone(s, fmt(seq.time));
  return seq;
}

async function runParallel(procs) {
  const s = step(`Parallel · ${procs} process${procs > 1 ? "es" : ""}`);
  const par = await postImage("/api/parallel", { procs });
  stepDone(s, fmt(par.total));
  return par;
}

function showAll(seq, par) {
  showStats(seq.time, par);
  showViewer(seq.input_url, par.url, seq.width, seq.height);
  showSplit(seq.height, par.procs);
  showBreakdown(par);
}

async function guard(fn) {
  if (!state.img) return alert("Choose an image first");
  busy(true);
  $("steps").innerHTML = "";
  try { await fn(); }
  catch (e) {
    const li = document.createElement("li");
    li.className = "err";
    li.textContent = e.message.slice(0, 200);
    $("steps").appendChild(li);
    $("steps").querySelectorAll("li.run").forEach((x) => x.remove());
  }
  busy(false);
}

$("runBtn").addEventListener("click", () => guard(async () => {
  const seq = await runSequential();
  showAll(seq, await runParallel(state.procs));
}));

$("benchBtn").addEventListener("click", () => guard(async () => {
  const seq = await runSequential();
  const runs = [];
  for (const p of [1, 2, 4, 8]) runs.push(await runParallel(p));
  const best = showBenchmark(seq.time, runs);
  showAll(seq, runs[best]);
}));

/* ---------- start ---------- */
(async () => {
  const info = await (await fetch("/api/info")).json();
  $("cores").textContent = `${info.cores} CPU threads`;
  if (!info.mpi) { $("mpiPill").classList.add("off"); $("mpiPill").lastChild.textContent = "MPI not found"; }
  else $("mpiPill").lastChild.textContent = "MPI ready";
  setImage(await post("/api/sample"), "badshahi_mosque.jpg");
})();
