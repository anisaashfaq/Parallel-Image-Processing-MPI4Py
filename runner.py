import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))


def find_mpiexec():
    exe = shutil.which("mpiexec")
    if exe:
        return exe
    guess = os.path.join(sys.prefix, "Library", "bin", "mpiexec.exe")
    if os.path.exists(guess):
        return guess
    raise RuntimeError("mpiexec not found. Run: pip install impi-rt")


def run_parallel(procs, image, name, amount=50, out=None):
    cmd = [find_mpiexec(), "-n", str(procs), sys.executable, os.path.join(HERE, "parallel.py"),
           image, "--filter", name, "--amount", str(amount), "--no-compare"]
    if out:
        cmd += ["--out", out]
    res = subprocess.run(cmd, capture_output=True, text=True, cwd=HERE)
    for line in res.stdout.splitlines():
        if line.startswith("RESULT,"):
            total, scatter, halo, compute, gather = (float(v) for v in line.split(",")[2:])
            return {"procs": procs, "total": total, "scatter": scatter, "halo": halo,
                    "compute": compute, "gather": gather}
    raise RuntimeError(f"Parallel run failed:\n{res.stdout}\n{res.stderr}")


def run_sequential(image, name, amount=50, out=None):
    cmd = [sys.executable, os.path.join(HERE, "sequential.py"), image,
           "--filter", name, "--amount", str(amount), "--no-compare"]
    if out:
        cmd += ["--out", out]
    res = subprocess.run(cmd, capture_output=True, text=True, cwd=HERE)
    for line in res.stdout.splitlines():
        if line.startswith("RESULT,"):
            return float(line.split(",")[1])
    raise RuntimeError(f"Sequential run failed:\n{res.stdout}\n{res.stderr}")
