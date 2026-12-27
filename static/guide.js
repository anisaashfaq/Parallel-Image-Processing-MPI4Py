const $g = (id) => document.getElementById(id);
const G_COLORS = ["#6366f1", "#22d3ee", "#10b981", "#f59e0b", "#f43f5e", "#a855f7", "#3b82f6", "#ec4899"];

/* ---------- Topbar system status pills ---------- */
(async () => {
  try {
    const res = await fetch("/api/info");
    if (!res.ok) return;
    const info = await res.json();
    if ($g("cores")) $g("cores").textContent = `${info.cores} CPU threads`;
    const pill = $g("mpiPill");
    if (pill) {
      if (!info.mpi) {
        pill.classList.add("off");
        pill.lastChild.textContent = "MPI not found";
      } else {
        pill.lastChild.textContent = "MPI ready";
      }
    }
  } catch (_) {
    // Ignore when viewing offline
  }
})();

/* ---------- Copy buttons ---------- */
document.querySelectorAll(".copy-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const code = btn.parentElement.querySelector("code");
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code.textContent);
    } catch (_) {
      const ta = document.createElement("textarea");
      ta.value = code.textContent;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    const prev = btn.textContent;
    btn.textContent = "Copied!";
    btn.classList.add("copied");
    setTimeout(() => {
      btn.textContent = prev;
      btn.classList.remove("copied");
    }, 1200);
  });
});

/* ---------- Interactive CLI Command Builder (/guide) ---------- */
if ($g("cliImage")) {
  const updateCli = () => {
    const img = $g("cliImage").value;
    const filter = $g("cliFilter").value;
    const procs = $g("cliProcs").value;
    const repeats = $g("cliRepeats").value;
    const amount = Number($g("cliAmount").value);

    $g("cliAmountWrap").hidden = filter !== "brightness";
    $g("cliAmountLabel").textContent = (amount > 0 ? "+" : "") + amount;

    const amtFlag = filter === "brightness" && amount !== 50 ? ` --amount ${amount}` : "";
    $g("cmdSeq").textContent = `python sequential.py ${img} --filter ${filter}${amtFlag}`;
    $g("cmdPar").textContent = `mpiexec -n ${procs} python parallel.py ${img} --filter ${filter}${amtFlag}`;
    $g("cmdBench").textContent = `python benchmark.py ${img} --filter ${filter}${amtFlag} --procs 1 2 4 8 --repeats ${repeats}`;
  };

  ["cliImage", "cliFilter", "cliProcs", "cliRepeats", "cliAmount"].forEach((id) =>
    $g(id).addEventListener("input", updateCli)
  );
  updateCli();
}

/* ---------- Interactive Row-Split & Halo Simulator (/how-it-works) ---------- */
if ($g("simRows")) {
  let simP = 4;
  let simHalo = true;

  const fmtBytes = (b) => {
    if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
    if (b >= 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${b} B`;
  };

  const renderSim = () => {
    const rows = Math.max(simP, Number($g("simRows").value) || 16);
    const cols = Math.max(16, Math.min(8000, Number($g("simCols").value) || 1600));
    $g("simRowsVal").textContent = rows;

    const base = Math.floor(rows / simP);
    const extra = rows % simP;
    const rowsPer = Array.from({ length: simP }, (_, r) => base + (r < extra ? 1 : 0));
    const totalBytes = rows * cols * 3;
    const haloMsgs = simHalo ? Math.max(0, (simP - 1) * 2) : 0;

    $g("simSummary").innerHTML =
      `<div class="sim-stat"><span>Base / Remainder</span><b>${base} rows (+1 for first ${extra})</b></div>` +
      `<div class="sim-stat"><span>Input RGB Payload</span><b>${fmtBytes(totalBytes)}</b></div>` +
      `<div class="sim-stat"><span>Halo Exchange Messages</span><b>${haloMsgs} row swaps</b></div>` +
      `<div class="sim-stat"><span>Rows / Rank Range</span><b>${rowsPer[rowsPer.length - 1]} &ndash; ${rowsPer[0]} rows</b></div>`;

    let start = 0;
    let disp = 0;
    const html = rowsPer.map((n, r) => {
      const count = n * cols * 3;
      const topLabel = r === 0
        ? `top halo: clamped local[0] (PROC_NULL)`
        : `top halo: 1 row from P${r - 1} (row ${start - 1})`;
      const botLabel = r === simP - 1
        ? `bottom halo: clamped local[-1] (PROC_NULL)`
        : `bottom halo: 1 row from P${r + 1} (row ${start + n})`;
      const blockRows = simHalo ? n + 2 : n;
      const blockHtml = `
        <div class="sim-row">
          <div class="sim-rank">Rank P${r}<small>${n} owned</small></div>
          <div class="sim-bar-stack">
            ${simHalo ? `<div class="sim-halo ${r === 0 ? "clamp" : ""}">${topLabel}</div>` : ""}
            <div class="sim-main" style="background:${G_COLORS[r % 8]}">rows ${start} &ndash; ${start + n - 1} (${n} rows)</div>
            ${simHalo ? `<div class="sim-halo ${r === simP - 1 ? "clamp" : ""}">${botLabel}</div>` : ""}
          </div>
          <div class="sim-meta">
            count: <b>${count.toLocaleString()}</b> B<br>
            displ: <b>${disp.toLocaleString()}</b> B<br>
            compute shape: <b>(${blockRows}, ${cols})</b>
          </div>
        </div>`;
      start += n;
      disp += count;
      return blockHtml;
    }).join("");

    $g("simStrips").innerHTML = html;
  };

  $g("simRows").addEventListener("input", renderSim);
  $g("simCols").addEventListener("input", renderSim);
  $g("simProcs").querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      $g("simProcs").querySelectorAll("button").forEach((x) => x.classList.remove("on"));
      b.classList.add("on");
      simP = Number(b.dataset.v);
      renderSim();
    })
  );
  $g("simHaloBtn").addEventListener("click", () => {
    simHalo = !simHalo;
    $g("simHaloBtn").classList.toggle("on", simHalo);
    $g("simHaloBtn").setAttribute("aria-pressed", String(simHalo));
    $g("simHaloBtn").lastElementChild.textContent = simHalo
      ? "Halo Filter (blur / sharpen / edge)"
      : "Point Filter (grayscale / brightness)";
    renderSim();
  });

  renderSim();
}
