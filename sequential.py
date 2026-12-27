import argparse
import os
import time

import numpy as np
from PIL import Image

from filters import FILTERS, apply_filter, add_edge_halo
from compare import save_comparison

HERE = os.path.dirname(os.path.abspath(__file__))


def run_sequential(rgb, name, amount=50):
    block = add_edge_halo(rgb) if FILTERS[name][0] else rgb
    start = time.perf_counter()
    result = apply_filter(name, block, amount)
    return result, time.perf_counter() - start


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("image", nargs="?", default="sample_images/badshahi_mosque.jpg")
    ap.add_argument("--filter", default="grayscale", choices=list(FILTERS))
    ap.add_argument("--amount", type=int, default=50)
    ap.add_argument("--out")
    ap.add_argument("--no-compare", action="store_true")
    args = ap.parse_args()

    original = Image.open(args.image).convert("RGB")
    result, elapsed = run_sequential(np.asarray(original), args.filter, args.amount)

    os.makedirs(os.path.join(HERE, "output"), exist_ok=True)
    out = args.out or os.path.join(HERE, "output", f"sequential_{args.filter}.png")
    Image.fromarray(result).save(out)
    if not args.no_compare:
        save_comparison(original, Image.fromarray(result), args.filter,
                        os.path.join(HERE, "output", f"compare_{args.filter}.jpg"))
    print(f"Sequential time: {elapsed:.4f} s")
    print(f"RESULT,{elapsed:.6f}")


if __name__ == "__main__":
    main()
