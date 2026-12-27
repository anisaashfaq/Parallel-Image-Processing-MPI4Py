import os
import uuid

import numpy as np
from flask import Flask, jsonify, render_template, request, send_from_directory
from PIL import Image

from filters import FILTERS
from runner import find_mpiexec, run_parallel, run_sequential

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "web_data")
SIZES = {"small": 800, "medium": 1600, "large": None}

app = Flask(__name__)
seq_cache = {}


def folder(img_id):
    if not img_id or not all(c.isalnum() or c == "-" for c in img_id):
        raise ValueError("bad id")
    return os.path.join(DATA, img_id)


class ImageMissing(Exception):
    pass


def working_image(img_id, size):
    d = folder(img_id)
    if not os.path.exists(os.path.join(d, "original.png")):
        raise ImageMissing()
    path = os.path.join(d, f"input_{size}.png")
    if not os.path.exists(path):
        img = Image.open(os.path.join(d, "original.png"))
        max_w = SIZES[size]
        if max_w and img.width > max_w:
            img = img.resize((max_w, round(img.height * max_w / img.width)), Image.LANCZOS)
        img.save(path)
    return path


def save_upload(img, img_id=None):
    img_id = img_id or uuid.uuid4().hex[:12]
    d = folder(img_id)
    os.makedirs(d, exist_ok=True)
    if not os.path.exists(os.path.join(d, "original.png")):
        img.convert("RGB").save(os.path.join(d, "original.png"))
    return jsonify(id=img_id, width=img.width, height=img.height,
                   url=f"/data/{img_id}/original.png")


@app.get("/")
def index():
    return render_template("index.html", page="lab")


@app.get("/guide")
def guide():
    sample_dir = os.path.join(HERE, "sample_images")
    samples = sorted(f for f in os.listdir(sample_dir) if f.lower().endswith((".jpg", ".jpeg", ".png"))) if os.path.isdir(sample_dir) else []
    return render_template("guide.html", page="guide", samples=samples)


@app.get("/how-it-works")
def how_it_works():
    return render_template("how_it_works.html", page="how")


@app.get("/api/info")
def info():
    try:
        find_mpiexec()
        mpi = True
    except RuntimeError:
        mpi = False
    return jsonify(cores=os.cpu_count(), mpi=mpi, filters=list(FILTERS))


@app.post("/api/upload")
def upload():
    f = request.files.get("image")
    if not f:
        return jsonify(error="No file"), 400
    return save_upload(Image.open(f.stream))


@app.post("/api/sample")
def sample():
    return save_upload(Image.open(os.path.join(HERE, "sample_images", "badshahi_mosque.jpg")), "sample")


@app.post("/api/sequential")
def sequential():
    j = request.json
    img_id, size, name, amount = j["id"], j["size"], j["filter"], int(j.get("amount", 50))
    src = working_image(img_id, size)
    out = os.path.join(folder(img_id), f"seq_{name}_{amount}_{size}.png")
    key = (img_id, size, name, amount)
    if key not in seq_cache or not os.path.exists(out):
        seq_cache[key] = run_sequential(src, name, amount, out)
    w, h = Image.open(src).size
    return jsonify(time=seq_cache[key], width=w, height=h,
                   input_url=f"/data/{img_id}/input_{size}.png",
                   url=f"/data/{img_id}/{os.path.basename(out)}")


@app.post("/api/parallel")
def parallel():
    j = request.json
    img_id, size, name = j["id"], j["size"], j["filter"]
    amount, procs = int(j.get("amount", 50)), int(j["procs"])
    src = working_image(img_id, size)
    d = folder(img_id)
    out = os.path.join(d, f"par_{name}_{amount}_{size}_{procs}.png")
    r = run_parallel(procs, src, name, amount, out)
    seq = os.path.join(d, f"seq_{name}_{amount}_{size}.png")
    r["identical"] = (bool(np.array_equal(np.asarray(Image.open(seq)), np.asarray(Image.open(out))))
                      if os.path.exists(seq) else None)
    r["url"] = f"/data/{img_id}/{os.path.basename(out)}"
    return jsonify(r)


@app.get("/data/<img_id>/<name>")
def data(img_id, name):
    return send_from_directory(folder(img_id), name)


@app.errorhandler(ImageMissing)
def image_missing(e):
    return jsonify(error="Image not found on the server. Please upload it again.",
                   code="IMAGE_MISSING"), 404


@app.errorhandler(Exception)
def error(e):
    return jsonify(error=str(e)), 500


if __name__ == "__main__":
    os.makedirs(DATA, exist_ok=True)
    print("Open http://127.0.0.1:5000")
    app.run(debug=False, threaded=True)
