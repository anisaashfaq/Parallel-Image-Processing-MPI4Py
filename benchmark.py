import argparse
import os

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from PIL import Image

from filters import FILTERS
from runner import run_parallel, run_sequential

HERE = os.path.dirname(os.path.abspath(__file__))
COLORS = {"Scatter": "#6366F1", "Halo": "#F59E0B", "Compute": "#10B981", "Gather": "#F43F5E"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("image", nargs="?", default="sample_images/badshahi_mosque.jpg")
    ap.add_argument("--filter", default="grayscale", choices=list(FILTERS))
    ap.add_argument("--amount", type=int, default=50)
    ap.add_argument("--procs", type=int, nargs="+", default=[1, 2, 4, 8])
    ap.add_argument("--repeats", type=int, default=1)
    args = ap.parse_args()

    image = os.path.abspath(args.image)
    name = args.filter
    out_dir = os.path.join(HERE, "results", name)
    os.makedirs(out_dir, exist_ok=True)
    os.makedirs(os.path.join(HERE, "output"), exist_ok=True)
    seq_png = os.path.join(HERE, "output", f"sequential_{name}.png")
    par_png = os.path.join(HERE, "output", f"parallel_{name}.png")

    t_seq = np.mean([run_sequential(image, name, args.amount, seq_png) for _ in range(args.repeats)])
    print(f"Sequential: {t_seq:.4f} s")

    rows = []
    for p in args.procs:
        runs = [run_parallel(p, image, name, args.amount, par_png) for _ in range(args.repeats)]
        r = {k: np.mean([x[k] for x in runs]) for k in runs[0]}
        r["speedup"] = t_seq / r["total"]
        r["efficiency"] = r["speedup"] / p
        rows.append(r)
        print(f"{p} processes: {r['total']:.4f} s  speedup {r['speedup']:.2f}x  "
              f"efficiency {r['efficiency'] * 100:.1f}%")

    same = np.array_equal(np.asarray(Image.open(seq_png)), np.asarray(Image.open(par_png)))
    print(f"Parallel output identical to sequential: {same}")

    with open(os.path.join(out_dir, "results.csv"), "w") as f:
        f.write("processes,time_s,speedup,efficiency_percent,scatter_s,halo_s,compute_s,gather_s\n")
        f.write(f"sequential,{t_seq:.4f},1.00,100.0,0,0,{t_seq:.4f},0\n")
        for r in rows:
            f.write(f"{int(r['procs'])},{r['total']:.4f},{r['speedup']:.2f},{r['efficiency'] * 100:.1f},"
                    f"{r['scatter']:.4f},{r['halo']:.4f},{r['compute']:.4f},{r['gather']:.4f}\n")

    ps = [int(r["procs"]) for r in rows]
    labels = [str(p) for p in ps]

    def save(fig_name):
        plt.grid(alpha=.3)
        plt.tight_layout()
        plt.savefig(os.path.join(out_dir, fig_name), dpi=150)
        plt.close()

    plt.figure(figsize=(6, 4))
    plt.plot(ps, [r["total"] for r in rows], "o-", color="#6366F1", label="Parallel")
    plt.axhline(t_seq, color="gray", linestyle="--", label="Sequential")
    plt.xlabel("Processes"); plt.ylabel("Time (s)"); plt.title(f"Execution time ({name})")
    plt.xticks(ps); plt.legend(); save("chart_time.png")

    plt.figure(figsize=(6, 4))
    plt.plot(ps, [r["speedup"] for r in rows], "o-", color="#10B981", label="Actual")
    plt.plot(ps, ps, "--", color="gray", label="Ideal")
    plt.xlabel("Processes"); plt.ylabel("Speedup (x)"); plt.title(f"Speedup ({name})")
    plt.xticks(ps); plt.legend(); save("chart_speedup.png")

    plt.figure(figsize=(6, 4))
    plt.bar(labels, [r["efficiency"] * 100 for r in rows], color="#F59E0B")
    plt.xlabel("Processes"); plt.ylabel("Efficiency (%)"); plt.title(f"Efficiency ({name})")
    plt.ylim(0, 120); save("chart_efficiency.png")

    plt.figure(figsize=(6, 4))
    bottom = np.zeros(len(rows))
    for label, key in [("Scatter", "scatter"), ("Halo", "halo"), ("Compute", "compute"), ("Gather", "gather")]:
        if key == "halo" and not FILTERS[name][0]:
            continue
        vals = np.array([r[key] for r in rows])
        plt.bar(labels, vals, bottom=bottom, label=label, color=COLORS[label])
        bottom += vals
    plt.xlabel("Processes"); plt.ylabel("Time (s)"); plt.title(f"Time breakdown ({name})")
    plt.legend(); save("chart_breakdown.png")

    print(f"Saved results/{name}/")


if __name__ == "__main__":
    main()
