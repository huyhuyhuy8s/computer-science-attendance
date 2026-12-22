"""Step 1: run the production face pipeline over public datasets and cache the features.

    python eval/extract.py --root ~/attendance-eval lfw calfw cplfw vn aflw degrade spoof planar

Everything goes through `face_ai.InsightFaceEngine`, the code the web app calls, so the numbers
describe the product and not a re-implementation. The cache holds embeddings of public benchmark
faces only; it stays outside Git.
"""

from __future__ import annotations

import argparse
import glob
import io
import os
import time
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import cv2
import numpy as np
import pandas as pd
from PIL import Image

os.environ.setdefault("ONNX_PROVIDERS", "CUDAExecutionProvider,CPUExecutionProvider")

import onnxruntime as ort  # noqa: E402

if "CUDA" in os.environ["ONNX_PROVIDERS"]:
    ort.preload_dlls()

from face_ai.insightface_engine import InsightFaceEngine  # noqa: E402
from insightface.model_zoo import get_model  # noqa: E402
from insightface.utils.face_align import norm_crop  # noqa: E402

PROVIDERS = os.environ["ONNX_PROVIDERS"].split(",")
RECOGNISERS = {"r50": "buffalo_l/w600k_r50", "mbf": "buffalo_s/w600k_mbf", "r100": "antelopev2/glintr100"}


class Tracing(InsightFaceEngine):
    """The production engine, also keeping the landmarks it normally throws away."""

    raw: list[Any]

    def _faces(self, bgr: np.ndarray, size: int) -> list[Any]:
        self.raw = super()._faces(bgr, size)
        self.bgr = bgr
        return self.raw


def lbp(crop: np.ndarray) -> np.ndarray:
    """Classical baseline (Ahonen et al. 2006): uniform LBP histograms on a 7x7 grid."""
    g = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY).astype(np.int16)
    c = g[1:-1, 1:-1]
    around = [(0, 0), (0, 1), (0, 2), (1, 2), (2, 2), (2, 1), (2, 0), (1, 0)]
    code = np.zeros(c.shape, np.uint8)
    for bit, (dy, dx) in enumerate(around):
        code |= ((g[dy : dy + c.shape[0], dx : dx + c.shape[1]] >= c).astype(np.uint8)) << bit
    bins = _UNIFORM[code]
    cells = [h for row in np.array_split(bins, 7) for h in np.array_split(row, 7, axis=1)]
    hist = np.concatenate([np.bincount(h.ravel(), minlength=59) / h.size for h in cells])
    v = np.sqrt(hist)  # the dot product of square roots is the Bhattacharyya similarity
    return (v / np.linalg.norm(v)).astype(np.float16)


def _uniform_table() -> np.ndarray:
    table, nxt = np.full(256, 58, np.uint8), 0
    for i in range(256):
        bits = [(i >> k) & 1 for k in range(8)]
        if sum(bits[k] != bits[(k + 1) % 8] for k in range(8)) <= 2:
            table[i], nxt = nxt, nxt + 1
    return table


_UNIFORM = _uniform_table()


class Extractor:
    def __init__(self, root: Path) -> None:
        self.engine = Tracing()
        self.models = {
            k: get_model(str(root / "models" / f"{p}.onnx"), providers=PROVIDERS) for k, p in RECOGNISERS.items()
        }

    def embed(self, crop: np.ndarray) -> dict[str, np.ndarray]:
        out = {}
        for k, m in self.models.items():
            v = m.get_feat(crop).ravel()
            out[k] = (v / np.linalg.norm(v)).astype(np.float32)
        return out | {"lbp": lbp(crop)}

    def __call__(self, image: Image.Image, only: str | None = None, centre: bool = False) -> dict[str, Any] | None:
        """The largest face, as the product picks it; None when no face is found.

        centre: the face in the middle instead. LFW labels that one, and bystanders can be larger.
        """
        faces = self.engine.analyze(image, single_face=True)
        if not faces:
            return None
        size, middle = np.array(image.size), np.array(image.size) / 2

        def rank(k: int) -> float:
            x1, y1, x2, y2 = faces[k].bbox
            if centre:
                return -float(np.linalg.norm((np.array([x1 + x2, y1 + y2]) / 2 - middle) / size))
            return (x2 - x1) * (y2 - y1)

        i = max(range(len(faces)), key=rank)
        f = faces[i]
        meta = {
            "yaw": f.yaw,
            "pitch": f.pitch,
            "quality": f.quality,
            "score": f.det_score,
            "bbox": f.bbox,
            "kps": self.engine.raw[i].kps,
        }
        if only:
            return meta | {only: f.embedding}
        crop = norm_crop(self.engine.bgr, self.engine.raw[i].kps, 112)
        e = self.embed(crop)
        assert float(e["r50"] @ f.embedding) > 0.999, "harness and product disagree"
        return meta | e


def save(root: Path, name: str, rows: list[dict[str, Any] | None], **extra: Any) -> None:
    """Rows without a face become zeros with found = False."""
    first = max((r for r in rows if r), key=len)
    out: dict[str, Any] = {"found": np.array([r is not None for r in rows])}
    for k, v in first.items():
        zero = np.zeros_like(np.asarray(v))
        out[k] = np.stack([np.asarray(r[k]) if r and k in r else zero for r in rows])
    np.savez(root / "cache" / f"{name}.npz", **out, **{k: np.asarray(v) for k, v in extra.items()})
    print(f"{name}: {len(rows)} images, {np.mean(out['found']):.4f} with a face", flush=True)


def verification(root: Path, x: Extractor, name: str) -> None:
    base = root / "data" / name
    pairs = pd.read_csv(base / "pairs.csv")
    a, b = list(pairs.image_a), list(pairs.image_b)
    images = {p.name: p for p in base.rglob("*.jpg")}
    # All of LFW: 13,233 images give enough impostor pairs to measure very low false match rates.
    files = sorted(images) if name == "lfw" else sorted({*a, *b})
    index = {f: i for i, f in enumerate(files)}
    rows = []
    paired = {*a, *b}
    for f in files:
        img = Image.open(images[f]).convert("RGB")
        if img.size == (112, 112):  # already aligned by the authors: nothing to detect
            rows.append(x.embed(np.asarray(img)[:, :, ::-1].copy()))
        else:
            r = x(img, only=None if f in paired else "r50", centre=True)
            rows.append(r)
    people = {p: i for i, p in enumerate(sorted({Path(f).stem.rsplit("_", 1)[0] for f in files}))}
    save(
        root,
        name,
        rows,
        a=[index[f] for f in a],
        b=[index[f] for f in b],
        same=pairs.is_same,
        fold=pairs.fold_id,
        person=[people[Path(f).stem.rsplit("_", 1)[0]] for f in files],
    )


def vietnamese(root: Path) -> tuple[pd.DataFrame, np.ndarray]:
    d = pd.read_parquet(glob.glob(str(root / "data/vn/data/*.parquet"))[0])
    return d, d.label.astype("category").cat.codes.to_numpy()


def decode(cell: dict[str, bytes]) -> Image.Image:
    return Image.open(io.BytesIO(cell["bytes"])).convert("RGB")


def degradations(rng: np.random.Generator) -> Iterator[tuple[str, float, Any]]:
    """What goes wrong in a classroom selfie, each at several strengths."""

    def jpeg(im: np.ndarray, q: float) -> np.ndarray:
        return cv2.imdecode(cv2.imencode(".jpg", im, [cv2.IMWRITE_JPEG_QUALITY, int(q)])[1], cv2.IMREAD_COLOR)

    def small(im: np.ndarray, px: float) -> np.ndarray:
        return cv2.resize(im, (int(px), int(px)), interpolation=cv2.INTER_AREA)

    def cover(im: np.ndarray, frac: float) -> np.ndarray:  # a mask, rising from the chin
        out, h = im.copy(), im.shape[0]
        out[int(h * (1 - frac)) :, :] = (200, 190, 180)
        return out

    def motion(im: np.ndarray, k: float) -> np.ndarray:
        kernel = np.zeros((int(k), int(k)), np.float32)
        kernel[int(k) // 2] = 1 / int(k)
        return cv2.filter2D(im, -1, kernel)

    f: dict[str, tuple[tuple[float, ...], Any]] = {
        "blur": ((1, 2, 3, 4, 6), lambda im, s: cv2.GaussianBlur(im, (0, 0), s)),
        "motion": ((5, 9, 13, 19, 25), motion),
        "dark": ((0.6, 0.4, 0.25, 0.15, 0.08), lambda im, g: np.clip(im * g, 0, 255).astype(np.uint8)),
        "bright": ((1.3, 1.6, 2.0, 2.6, 3.4), lambda im, g: np.clip(im * g, 0, 255).astype(np.uint8)),
        "noise": (
            (10, 20, 30, 45, 60),
            lambda im, s: np.clip(im + rng.normal(0, s, im.shape), 0, 255).astype(np.uint8),
        ),
        "jpeg": ((50, 30, 20, 10, 5), jpeg),
        "small": ((112, 80, 56, 40, 28), small),
        "cover": ((0.2, 0.3, 0.4, 0.5, 0.6), cover),
    }
    for name, (levels, fn) in f.items():
        for level in levels:
            yield name, level, lambda im, fn=fn, level=level: fn(im, level)


def planar(bgr: np.ndarray, degrees: float, distance: float) -> np.ndarray:
    """A flat print of the photo, turned about its vertical axis and seen by a pinhole camera.

    distance: camera to print, in print widths. A phone held close sees strong perspective.
    """
    h, w = bgr.shape[:2]
    t = np.deg2rad(degrees)
    corners = np.array([[-0.5, -0.5 * h / w], [0.5, -0.5 * h / w], [0.5, 0.5 * h / w], [-0.5, 0.5 * h / w]])
    z = distance + corners[:, 0] * np.sin(t)
    xy = np.stack([corners[:, 0] * np.cos(t) / z, corners[:, 1] / z], 1) * distance
    dst = (xy * w + [w * 0.75, h * 0.75]).astype(np.float32)
    src = np.array([[0, 0], [w, 0], [w, h], [0, h]], np.float32)
    return cv2.warpPerspective(
        bgr, cv2.getPerspectiveTransform(src, dst), (int(w * 1.5), int(h * 1.5)), borderValue=(128,) * 3
    )


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", type=Path, required=True)
    ap.add_argument("parts", nargs="+")
    args = ap.parse_args()
    root: Path = args.root.expanduser()
    (root / "cache").mkdir(exist_ok=True)
    x = Extractor(root)
    for part in args.parts:
        t0 = time.perf_counter()
        if part in ("lfw", "calfw", "cplfw"):
            verification(root, x, part)
        elif part == "vn":
            d, person = vietnamese(root)
            save(root, "vn", [x(decode(c)) for c in d.image], person=person)
        elif part == "own":  # data/own/<person>/*.jpg: people who agreed to take part
            files = sorted((root / "data/own").glob("*/*.jpg"))
            people = {p: i for i, p in enumerate(sorted({f.parent.name for f in files}))}
            save(
                root,
                "own",
                [x(Image.open(f).convert("RGB")) for f in files],
                person=[people[f.parent.name] for f in files],
            )
        elif part == "degrade":
            d, person = vietnamese(root)
            rng = np.random.default_rng(0)
            pick = np.sort(rng.choice(len(d), 400, replace=False))
            images = [cv2.cvtColor(np.asarray(decode(d.image[i])), cv2.COLOR_RGB2BGR) for i in pick]
            rows, kind, level = [], [], []
            for name, lv, fn in degradations(rng):
                for im in images:
                    rows.append(x(Image.fromarray(fn(im)[:, :, ::-1].copy()), only="r50"))
                    kind.append(name)
                    level.append(lv)
            save(root, "degrade", rows, kind=kind, level=level, source=np.tile(pick, len(rows) // len(pick)))
        elif part == "aflw":
            from insightface.app import FaceAnalysis
            from scipy.io import loadmat

            app = FaceAnalysis("buffalo_l", allowed_modules=["detection", "landmark_3d_68"], providers=PROVIDERS)
            lm = app.models["landmark_3d_68"]
            rows, truth, dense = [], [], []
            for f in sorted(glob.glob(str(root / "data/aflw/AFLW2000/*.jpg"))):
                truth.append(np.rad2deg(loadmat(f[:-3] + "mat")["Pose_Para"][0][:3]))
                r = x(Image.open(f).convert("RGB"), only="r50")
                rows.append(r)
                pose = np.zeros(3)
                if r:
                    face = max(x.engine.raw, key=lambda k: np.prod(k.bbox[2:4] - k.bbox[:2]))
                    lm.get(x.engine.bgr, face)
                    pose = np.asarray(face.pose)
                dense.append(pose)
            save(root, "aflw", rows, truth=truth, dense=dense)
        elif part == "planar":
            # Near-frontal faces from AFLW2000, "printed" and turned: does a flat photo pass?
            z = np.load(root / "cache/aflw.npz")
            files = sorted(glob.glob(str(root / "data/aflw/AFLW2000/*.jpg")))
            pick = np.flatnonzero(z["found"] & (np.abs(z["truth"][:, 1]) < 10) & (np.abs(z["yaw"]) < 0.1))[:150]
            rows, deg, dist, src = [], [], [], []
            for i in pick:
                im = cv2.imread(files[i])
                for dd in (1.0, 2.0, 4.0):
                    for t in range(-60, 61, 10):
                        rows.append(x(Image.fromarray(planar(im, t, dd)[:, :, ::-1].copy()), only="r50"))
                        deg.append(t), dist.append(dd), src.append(i)
            save(root, "planar", rows, deg=deg, dist=dist, source=src)
        elif part == "spoof":
            nets = {}
            for n in ("V2", "V1SE"):
                nets[n] = ort.InferenceSession(str(root / f"models/MiniFASNet{n}.onnx"), providers=PROVIDERS)
            scale = {"V2": 2.7, "V1SE": 4.0}
            cols: dict[str, list[Any]] = {"live": [], "V2": [], "V1SE": [], "shard": []}
            missed = 0
            for f in sorted(glob.glob(str(root / "data/spoof/data/*.parquet"))):
                d = pd.read_parquet(f)
                for cell, cls in zip(d.Filepath, d.Class, strict=True):
                    img = decode(cell)
                    faces = x.engine.analyze(img, single_face=True)
                    if not faces:
                        missed += 1
                        continue
                    b = max(faces, key=lambda k: np.prod(np.subtract(k.bbox[2:], k.bbox[:2]))).bbox
                    bgr = np.asarray(img)[:, :, ::-1]
                    for n, net in nets.items():
                        out = net.run(None, {net.get_inputs()[0].name: fas_crop(bgr, b, scale[n])})[0][0]
                        p = np.exp(out - out.max())
                        cols[n].append(p / p.sum())
                    cols["live"].append(cls == "live")
                    cols["shard"].append(os.path.basename(f)[:10])
            np.savez(root / "cache/spoof.npz", missed=missed, **{k: np.asarray(v) for k, v in cols.items()})
            print("spoof", len(cols["live"]), "missed", missed)
        print(f"  {part} took {time.perf_counter() - t0:.0f}s", flush=True)


def fas_crop(bgr: np.ndarray, box: tuple[float, ...], scale: float) -> np.ndarray:
    """MiniFASNet's own crop: the box grown by `scale`, kept inside the image, 80x80 BGR 0-255."""
    H, W = bgr.shape[:2]
    x1, y1, x2, y2 = box
    w, h = x2 - x1, y2 - y1
    s = min((H - 1) / h, (W - 1) / w, scale)
    cx, cy, nw, nh = x1 + w / 2, y1 + h / 2, w * s, h * s
    left, top = min(max(cx - nw / 2, 0), W - 1 - nw), min(max(cy - nh / 2, 0), H - 1 - nh)
    crop = bgr[int(top) : int(top + nh) + 1, int(left) : int(left + nw) + 1]
    return cv2.resize(crop, (80, 80)).astype(np.float32).transpose(2, 0, 1)[None]


if __name__ == "__main__":
    main()
