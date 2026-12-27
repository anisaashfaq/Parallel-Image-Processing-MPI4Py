import argparse
import os

import numpy as np
from mpi4py import MPI
from PIL import Image

from filters import FILTERS, apply_filter
from compare import save_comparison

HERE = os.path.dirname(os.path.abspath(__file__))


def split_rows(rows, size):
    base, extra = divmod(rows, size)
    return [base + (1 if r < extra else 0) for r in range(size)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("image", nargs="?", default="sample_images/badshahi_mosque.jpg")
    ap.add_argument("--filter", default="grayscale", choices=list(FILTERS))
    ap.add_argument("--amount", type=int, default=50)
    ap.add_argument("--out")
    ap.add_argument("--no-compare", action="store_true")
    args = ap.parse_args()

    comm = MPI.COMM_WORLD
    rank = comm.Get_rank()
    size = comm.Get_size()
    needs_halo, out_ch = FILTERS[args.filter]

    if rank == 0:
        original = Image.open(args.image).convert("RGB")
        rgb = np.ascontiguousarray(np.asarray(original))
        shape = np.array(rgb.shape[:2], dtype=np.int64)
    else:
        rgb = None
        shape = np.empty(2, dtype=np.int64)

    comm.Bcast(shape, root=0)
    rows, cols = int(shape[0]), int(shape[1])
    if rows < size:
        if rank == 0:
            print("Error: more processes than image rows.")
        return

    rows_per = split_rows(rows, size)
    my_rows = rows_per[rank]
    in_counts = [r * cols * 3 for r in rows_per]
    in_displs = [sum(in_counts[:r]) for r in range(size)]

    comm.Barrier()
    t0 = MPI.Wtime()

    # Scatterv
    local = np.empty((my_rows, cols, 3), dtype=np.uint8)
    comm.Scatterv([rgb, in_counts, in_displs, MPI.UNSIGNED_CHAR] if rank == 0 else None,
                  local, root=0)
    comm.Barrier()
    t1 = MPI.Wtime()

    # Halo exchange
    if needs_halo:
        up = rank - 1 if rank > 0 else MPI.PROC_NULL
        down = rank + 1 if rank < size - 1 else MPI.PROC_NULL
        top = np.empty((1, cols, 3), dtype=np.uint8)
        bottom = np.empty((1, cols, 3), dtype=np.uint8)
        comm.Sendrecv(np.ascontiguousarray(local[:1]), dest=up, recvbuf=bottom, source=down)
        comm.Sendrecv(np.ascontiguousarray(local[-1:]), dest=down, recvbuf=top, source=up)
        if rank == 0:
            top = local[:1]
        if rank == size - 1:
            bottom = local[-1:]
        block = np.concatenate([top, local, bottom], axis=0)
    else:
        block = local
    comm.Barrier()
    t2 = MPI.Wtime()

    # Compute
    local_out = np.ascontiguousarray(apply_filter(args.filter, block, args.amount))
    comm.Barrier()
    t3 = MPI.Wtime()

    # Gatherv
    out_counts = [r * cols * out_ch for r in rows_per]
    out_displs = [sum(out_counts[:r]) for r in range(size)]
    if rank == 0:
        result = np.empty((rows, cols) if out_ch == 1 else (rows, cols, 3), dtype=np.uint8)
        recv = [result, out_counts, out_displs, MPI.UNSIGNED_CHAR]
    else:
        recv = None
    comm.Gatherv(local_out, recv, root=0)
    t4 = MPI.Wtime()

    if rank == 0:
        os.makedirs(os.path.join(HERE, "output"), exist_ok=True)
        out = args.out or os.path.join(HERE, "output", f"parallel_{args.filter}.png")
        Image.fromarray(result).save(out)
        if not args.no_compare:
            save_comparison(original, Image.fromarray(result), args.filter,
                            os.path.join(HERE, "output", f"compare_{args.filter}.jpg"))
        print(f"Scatter {t1 - t0:.4f}s | Halo {t2 - t1:.4f}s | "
              f"Compute {t3 - t2:.4f}s | Gather {t4 - t3:.4f}s")
        print(f"Parallel time ({size} processes): {t4 - t0:.4f} s")
        print(f"RESULT,{size},{t4 - t0:.6f},{t1 - t0:.6f},{t2 - t1:.6f},{t3 - t2:.6f},{t4 - t3:.6f}")


if __name__ == "__main__":
    main()
