import numpy as np

# name: (needs halo rows, output channels)
FILTERS = {
    "grayscale":  (False, 1),
    "brightness": (False, 3),
    "blur":       (True, 3),
    "sharpen":    (True, 3),
    "edge":       (True, 1),
}


def to_grayscale(rgb):
    rows, cols, _ = rgb.shape
    gray = np.empty((rows, cols), dtype=np.uint8)
    for i in range(rows):
        row = rgb[i].tolist()
        out = [0] * cols
        for j in range(cols):
            r, g, b = row[j]
            out[j] = int(0.299 * r + 0.587 * g + 0.114 * b)
        gray[i] = out
    return gray


def brightness(rgb, amount=50):
    result = np.empty_like(rgb)
    for i in range(rgb.shape[0]):
        result[i] = [[min(255, max(0, v + amount)) for v in px] for px in rgb[i].tolist()]
    return result


def _convolve(channel, kernel, divisor):
    k0, k1, k2, k3, k4, k5, k6, k7, k8 = kernel
    padded = [[r[0]] + r + [r[-1]] for r in channel]
    width = len(channel[0])
    out = []
    for i in range(1, len(padded) - 1):
        a, b, c = padded[i - 1], padded[i], padded[i + 1]
        row = [0] * width
        for j in range(width):
            s = (k0 * a[j] + k1 * a[j + 1] + k2 * a[j + 2]
                 + k3 * b[j] + k4 * b[j + 1] + k5 * b[j + 2]
                 + k6 * c[j] + k7 * c[j + 1] + k8 * c[j + 2]) // divisor
            row[j] = 0 if s < 0 else (255 if s > 255 else s)
        out.append(row)
    return out


def _convolve_rgb(rgb, kernel, divisor):
    return np.dstack([np.array(_convolve(rgb[..., c].tolist(), kernel, divisor), dtype=np.uint8)
                      for c in range(3)])


def blur(rgb):
    return _convolve_rgb(rgb, (1, 1, 1, 1, 1, 1, 1, 1, 1), 9)


def sharpen(rgb):
    return _convolve_rgb(rgb, (0, -1, 0, -1, 5, -1, 0, -1, 0), 1)


def edge(rgb):
    gray = to_grayscale(rgb).tolist()
    padded = [[r[0]] + r + [r[-1]] for r in gray]
    width = len(gray[0])
    out = []
    for i in range(1, len(padded) - 1):
        a, b, c = padded[i - 1], padded[i], padded[i + 1]
        row = [0] * width
        for j in range(width):
            gx = (a[j + 2] + 2 * b[j + 2] + c[j + 2]) - (a[j] + 2 * b[j] + c[j])
            gy = (c[j] + 2 * c[j + 1] + c[j + 2]) - (a[j] + 2 * a[j + 1] + a[j + 2])
            m = abs(gx) + abs(gy)
            row[j] = 255 if m > 255 else m
        out.append(row)
    return np.array(out, dtype=np.uint8)


def apply_filter(name, block, amount=50):
    if name == "grayscale":
        return to_grayscale(block)
    if name == "brightness":
        return brightness(block, amount)
    if name == "blur":
        return blur(block)
    if name == "sharpen":
        return sharpen(block)
    if name == "edge":
        return edge(block)
    raise ValueError(f"Unknown filter: {name}")


def add_edge_halo(rgb):
    return np.concatenate([rgb[:1], rgb, rgb[-1:]], axis=0)
