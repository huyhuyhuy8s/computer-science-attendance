"""Step 2: turn cached features into the numbers of the technical report.

    python eval/analyse.py --root ~/attendance-eval --out apps/web/src/app/evaluation

Writes results.json (aggregates only, no names, no embeddings). Figures are drawn by plot.py.
Definitions follow ISO/IEC 19795-1 (FMR, FNMR) and ISO/IEC 30107-3 (APCER, BPCER).
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import numpy as np

MODELS = ("r50", "r100", "mbf", "lbp")
GRID = np.round(np.arange(0.0, 0.901, 0.01), 2)
OLD, NEW = {"high": 0.55, "low": 0.40}, {"high": 0.45, "low": 0.35}
CLASS_SIZE = 59
SEED = 2026


def wilson(k: float, n: float) -> list[float]:
    """95% interval of a proportion; honest near 0, unlike the normal approximation."""
    if n == 0:
        return [0.0, 1.0]
    z, p = 1.96, k / n
    mid, half = p + z * z / (2 * n), z * np.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return [max(0.0, float((mid - half) / (1 + z * z / n))), min(1.0, float((mid + half) / (1 + z * z / n)))]


def roc(gen: np.ndarray, imp: np.ndarray, points: int = 120) -> dict[str, Any]:
    imp = np.sort(imp)
    out: dict[str, Any] = {"genuine": len(gen), "impostor": len(imp)}
    t = np.unique(np.concatenate([gen, imp[:: max(1, len(imp) // 20000)]]))
    fmr, fnmr = 1 - np.searchsorted(imp, t) / len(imp), np.searchsorted(np.sort(gen), t) / len(gen)
    i = int(np.argmin(np.abs(fmr - fnmr)))
    out["eer"], out["eer_threshold"] = float((fmr[i] + fnmr[i]) / 2), float(t[i])
    out["auc"] = float(np.searchsorted(imp, gen).mean() / len(imp))
    for f in (1e-2, 1e-3, 1e-4, 1e-5, 1e-6):
        if len(imp) * f < 3:  # fewer than three expected errors says nothing
            continue
        cut = imp[len(imp) - 1 - int(len(imp) * f)]
        tar = float(np.mean(gen > cut))
        out[f"tar@{f:g}"] = {"tar": tar, "threshold": float(cut), "ci": wilson(tar * len(gen), len(gen))}
    keep = np.unique(np.linspace(0, len(t) - 1, points).astype(int))
    out["curve"] = {"fmr": fmr[keep].round(7).tolist(), "tar": (1 - fnmr[keep]).round(5).tolist()}
    return out


def tenfold(score: np.ndarray, same: np.ndarray, fold: np.ndarray) -> dict[str, float]:
    """The standard LFW protocol: the threshold comes from nine folds, accuracy from the tenth."""
    acc = []
    for f in np.unique(fold):
        tr, te = fold != f, fold == f
        cuts = np.unique(score[tr])
        cuts = cuts[:: max(1, len(cuts) // 2000)]
        best = cuts[int(np.argmax([np.mean((score[tr] >= c) == same[tr]) for c in cuts]))]
        acc.append(np.mean((score[te] >= best) == same[te]))
    return {"accuracy": float(np.mean(acc)), "sd": float(np.std(acc, ddof=1))}


def all_pairs(e: np.ndarray, who: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    gen, imp = [], []
    for i in range(0, len(e), 2000):
        s = (e[i : i + 2000] @ e.T).astype(np.float32)
        same = who[i : i + 2000, None] == who[None]
        upper = np.arange(i, min(i + 2000, len(e)))[:, None] < np.arange(len(e))[None]
        gen.append(s[same & upper])
        imp.append(s[~same & upper])
    return np.concatenate(gen), np.concatenate(imp)


def rates(gen: np.ndarray, imp: np.ndarray, grid: np.ndarray = GRID) -> dict[str, list[float]]:
    g, i = np.sort(gen), np.sort(imp)
    return {
        "threshold": grid.tolist(),
        "fnmr": (np.searchsorted(g, grid) / len(g)).round(6).tolist(),
        "fmr": (1 - np.searchsorted(i, grid) / len(i)).round(9).tolist(),
    }


def hist(x: np.ndarray, bins: np.ndarray) -> list[float]:
    return (np.histogram(x, bins)[0] / len(x)).round(7).tolist()


def benchmarks(cache: Path) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for name in ("lfw", "calfw", "cplfw"):
        f = cache / f"{name}.npz"
        if not f.exists():
            continue
        z = np.load(f)
        ok = z["found"][z["a"]] & z["found"][z["b"]]
        same = z["same"].astype(bool)
        d: dict[str, Any] = {
            "images": len(z["found"]),
            "no_face": int((~z["found"]).sum()),
            "pairs": len(same),
            "models": {},
        }
        for m in MODELS:
            s = np.einsum("ij,ij->i", z[m][z["a"]].astype(np.float32), z[m][z["b"]].astype(np.float32))
            s[~ok] = -1  # a face that was not found is a rejected pair, not a skipped one
            d["models"][m] = tenfold(s, same, z["fold"]) | roc(s[same], s[~same])
        out[name] = d
        if name == "lfw":  # every pair in the dataset, to reach very low false match rates
            keep = z["found"]
            gen, imp = all_pairs(z["r50"][keep], z["person"][keep])
            d["all_pairs"] = roc(gen, imp) | {"rates": rates(gen, imp)}
    return out


def clean_vn(e: np.ndarray, who: np.ndarray) -> np.ndarray:
    """Images whose label is almost certainly wrong: unlike their own set, or a copy of another's.

    The set was scraped from the web. Mislabelled images count as recognition errors, so both the
    raw and the cleaned numbers are reported.
    """
    keep = np.ones(len(e), bool)
    centre = {p: np.median(e[who == p], 0) for p in np.unique(who)}
    names = np.array(sorted(centre))
    c = np.stack([centre[p] / np.linalg.norm(centre[p]) for p in names])
    s = e @ c.T
    own = s[np.arange(len(e)), np.searchsorted(names, who)]
    s[np.arange(len(e)), np.searchsorted(names, who)] = -1
    keep &= ~((own < 0.3) | (s.max(1) > own))
    return keep


def vietnamese(cache: Path) -> tuple[dict[str, Any], dict[str, Any]]:
    z = np.load(cache / "vn.npz")
    found, who = z["found"], z["person"]
    e, w = z["r50"][found], who[found]
    keep = clean_vn(e, w)
    twins = np.zeros(0)
    out: dict[str, Any] = {
        "images": len(found),
        "people": len(np.unique(who)),
        "no_face": int((~found).sum()),
        "suspect_labels": int((~keep).sum()),
        "models": {},
    }
    # Two "people" whose centres nearly coincide are one person under two labels.
    e, w = e[keep], w[keep]
    names = np.unique(w)
    c = np.stack([e[w == p].mean(0) for p in names])
    c /= np.linalg.norm(c, axis=1, keepdims=True)
    cc = c @ c.T - np.eye(len(c))
    twins = np.argwhere(np.triu(cc) > 0.6)
    out["same_person_two_labels"] = len(twins)
    for a, b in twins:
        w = np.where(w == names[b], names[a], w)
    for m in MODELS:
        gen, imp = all_pairs(z[m][found][keep].astype(np.float32), w)
        r = roc(gen, imp)
        if m == "r50":
            bins = np.linspace(-0.4, 1, 71)
            r |= {
                "rates": rates(gen, imp),
                "hist": {"bins": bins.round(3).tolist(), "gen": hist(gen, bins), "imp": hist(imp, bins)},
            }
            r["at"] = {
                str(t): {
                    "fmr": float(np.mean(imp >= t)),
                    "false_matches": int(np.sum(imp >= t)),
                    "fnmr": float(np.mean(gen < t)),
                    "fnmr_ci": wilson(float(np.sum(gen < t)), len(gen)),
                }
                for t in (0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55)
            }
            # Interval for FMR: resample people, because pairs that share a person are not independent.
            out["fmr_ci"] = person_bootstrap(e, w, (0.3, 0.35, 0.4, 0.45, 0.55))
        out["models"][m] = r
    raw_g, raw_i = all_pairs(z["r50"][found], who[found])
    out["raw"] = {
        str(t): {"fmr": float(np.mean(raw_i >= t)), "fnmr": float(np.mean(raw_g < t))} for t in (0.35, 0.45, 0.55)
    }
    room = classroom(e, w)
    room["calibration"] = calibrate(e, w)
    room["identify"] = identify(e, w)
    raw_room = classroom(z["r50"][found], who[found], 500)  # nothing cleaned: labels wrong and all
    room["uncleaned"] = {k: raw_room["template"]["mean_of_5"][k] for k in ("refuse", "friend")}
    return out, room


def person_bootstrap(
    e: np.ndarray, w: np.ndarray, cuts: tuple[float, ...], times: int = 1000
) -> dict[str, list[float]]:
    rng = np.random.default_rng(SEED)
    names = np.unique(w)
    s = e @ e.T
    code = np.searchsorted(names, w)
    out = {}
    onehot = np.eye(len(names), dtype=np.float32)[code]
    n = onehot.sum(0)
    for t in cuts:
        hits = onehot.T @ (s >= t).astype(np.float32) @ onehot
        np.fill_diagonal(hits, 0)
        total = np.outer(n, n)
        np.fill_diagonal(total, 0)
        vals = []
        for _ in range(times):
            k = np.bincount(rng.integers(0, len(names), len(names)), minlength=len(names)).astype(float)
            vals.append(float(k @ hits @ k / (k @ total @ k)))
        out[str(t)] = np.percentile(vals, [2.5, 97.5]).tolist()
    return out


def classroom(e: np.ndarray, w: np.ndarray, classes: int = 6000) -> dict[str, Any]:
    """Random classes of 59: what each threshold means for real rules of the product.

    block:   someone is wrongly told their face belongs to a classmate when they register
    friend:  the most similar classmate checks in on someone's phone and is let through
    refuse:  an honest student is refused at check-in (best score against five enrolled photos)
    """
    rng = np.random.default_rng(SEED)
    names = np.array([p for p in np.unique(w) if np.sum(w == p) >= 10])
    idx = {p: np.flatnonzero(w == p) for p in names}
    cuts = GRID[GRID >= 0.2]
    block, friend, refuse, pairs_hit = (np.zeros(len(cuts)) for _ in range(4))
    ranks = {k: np.zeros(len(cuts)) for k in (1, 2, 3, 5)}
    mean_rule, mean_block = np.zeros(len(cuts)), np.zeros(len(cuts))
    mean_friend = np.zeros(len(cuts))
    one_friend = np.zeros(len(cuts))
    first = 0
    n_people = 0
    bins = np.linspace(-0.1, 1, 56)
    own_hist, near_hist = np.zeros(55), np.zeros(55)
    for _ in range(classes):
        people = rng.choice(names, CLASS_SIZE, replace=False)
        take = np.stack([rng.choice(idx[p], 6, replace=False) for p in people])
        gallery, probe = e[take[:, :5]], e[take[:, 5]]  # 59x5xD, 59xD
        s = np.einsum("pkd,qd->pqk", gallery, probe)  # person enrolled, person asking, photo
        best = s.max(2)
        own = np.diag(best)
        others = best.copy()
        np.fill_diagonal(others, -1)
        # Registration compares the new front photo with every classmate's five.
        block += np.array([np.any(others >= t) for t in cuts])
        nearest = others.max(1)  # per account, the classmate who fools it best
        friend += (nearest[:, None] >= cuts).sum(0)
        pairs_hit += (others[~np.eye(CLASS_SIZE, dtype=bool)][:, None] >= cuts).sum(0)
        refuse += (own[:, None] < cuts).sum(0)
        for k in ranks:
            ranks[k] += (np.diagonal(s[:, :, :k].max(2))[:, None] < cuts).sum(0)
        centre = gallery.mean(1)
        centre /= np.linalg.norm(centre, axis=1, keepdims=True)
        m = centre @ probe.T
        mean_rule += (np.diag(m)[:, None] < cuts).sum(0)
        own_hist += np.histogram(np.diag(m), bins)[0]
        np.fill_diagonal(m, -1)
        near_hist += np.histogram(m.max(1), bins)[0]
        mean_block += np.array([np.any(m >= t) for t in cuts])
        mean_friend += (m.max(1)[:, None] >= cuts).sum(0)
        o = s[:, :, 0].copy()
        np.fill_diagonal(o, -1)
        one_friend += (o.max(1)[:, None] >= cuts).sum(0)
        first += int(np.sum(best.argmax(0) == np.arange(CLASS_SIZE)))
        n_people += CLASS_SIZE

    def refused_when(friends: np.ndarray, refused: np.ndarray, rate: float) -> float:
        """Honest students not accepted, at the threshold that lets `rate` of the lookalikes in."""
        some = friends > 0
        return float(np.interp(-np.log(rate), -np.log(friends[some] / n_people), refused[some] / n_people))

    equal = {
        str(r): {"best_of_5": refused_when(friend, refuse, r), "mean_of_5": refused_when(mean_friend, mean_rule, r)}
        for r in (0.01, 0.001, 0.0003)
    }
    return {
        "equal_security": equal,
        "size": CLASS_SIZE,
        "classes": classes,
        "people_pool": len(names),
        "threshold": cuts.tolist(),
        "block": (block / classes).round(5).tolist(),
        "friend": (friend / n_people).round(6).tolist(),
        "refuse": (refuse / n_people).round(5).tolist(),
        "random_classmate": (pairs_hit / (classes * CLASS_SIZE * (CLASS_SIZE - 1))).round(8).tolist(),
        "rank1": first / n_people,
        "hist": {
            "bins": bins.round(3).tolist(),
            "own": (own_hist / n_people).round(5).tolist(),
            "nearest": (near_hist / n_people).round(5).tolist(),
        },
        "enrolled": {str(k): (v / n_people).round(5).tolist() for k, v in ranks.items()},
        "template": {
            "best_of_5": {
                "refuse": (refuse / n_people).round(5).tolist(),
                "friend": (friend / n_people).round(6).tolist(),
            },
            "mean_of_5": {
                "refuse": (mean_rule / n_people).round(5).tolist(),
                "friend": (mean_friend / n_people).round(6).tolist(),
                "block": (mean_block / classes).round(5).tolist(),
            },
            "one_photo": {
                "refuse": (ranks[1] / n_people).round(5).tolist(),
                "friend": (one_friend / n_people).round(6).tolist(),
            },
        },
    }


def identify(e: np.ndarray, w: np.ndarray, rounds: int = 3000) -> dict[str, Any]:
    """Check-in without an account (ADR 0013): one face against everybody whose class is open now.

    For enrolled students: recognised, taken for somebody else, or asked to try again.
    For strangers, who are enrolled nowhere: how often they are taken for a student.
    margin: how much better the best match must be than the second.
    """
    rng = np.random.default_rng(SEED)
    names = np.array([p for p in np.unique(w) if np.sum(w == p) >= 10])
    idx = {p: np.flatnonzero(w == p) for p in names}
    rows = []
    for classes in (1, 2, 3):
        size = classes * CLASS_SIZE
        top, second, right, stranger, stranger2 = [], [], [], [], []
        for _ in range(rounds):
            people = rng.permutation(names)
            take = np.stack([rng.choice(idx[p], 6, replace=False) for p in people[:size]])
            centre = e[take[:, :5]].mean(1)
            centre /= np.linalg.norm(centre, axis=1, keepdims=True)
            out = np.array([rng.choice(idx[p]) for p in people[size:]])
            m = centre @ e[np.concatenate([take[:, 5], out])].T
            two = np.partition(m, -2, axis=0)[-2:]
            top.append(two[1, :size])
            second.append(two[0, :size])
            right.append(m[:, :size].argmax(0) == np.arange(size))
            stranger.append(two[1, size:])
            stranger2.append(two[0, size:])
        t, s, r, x, x2 = (np.concatenate(a) for a in (top, second, right, stranger, stranger2))
        for high in (0.4, 0.45, 0.5):
            for margin in (0.0, 0.1):
                ok = (t >= high) & (t - s >= margin)
                bad = (x >= high) & (x - x2 >= margin)
                rows.append(
                    {
                        "classes": classes,
                        "searched": size,
                        "high": high,
                        "margin": margin,
                        "recognised": float(np.mean(ok & r)),
                        "wrong_person": float(np.mean(ok & ~r)),
                        "try_again": float(np.mean(~ok)),
                        "stranger_accepted": float(np.mean(bad)),
                        "students": len(t),
                        "strangers": len(x),
                    }
                )
    return {"people_pool": len(names), "rounds": rounds, "rows": rows}


def calibrate(e: np.ndarray, w: np.ndarray, splits: int = 20, classes: int = 150) -> dict[str, Any]:
    """Choose the thresholds on half of the people, then measure them on the other half.

    Policy. Written after a first look at the whole set, so this checks that the choice holds for
    other people; it is not a pre-registered test:
    high: the most similar classmate is accepted without review at most once in 1,000 accounts
    low:  at most 1.5% of honest students are refused outright
    """
    rng = np.random.default_rng(SEED)
    names = np.array([p for p in np.unique(w) if np.sum(w == p) >= 10])
    idx = {p: np.flatnonzero(w == p) for p in names}

    def scores(people: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        own, other = [], []
        for _ in range(classes):
            who = rng.choice(people, CLASS_SIZE, replace=False)
            take = np.stack([rng.choice(idx[p], 6, replace=False) for p in who])
            centre = e[take[:, :5]].mean(1)
            centre /= np.linalg.norm(centre, axis=1, keepdims=True)
            m = centre @ e[take[:, 5]].T
            own.append(np.diag(m).copy())
            np.fill_diagonal(m, -1)
            other.append(m.max(1))
        return np.concatenate(own), np.concatenate(other)

    rows = []
    for _ in range(splits):
        order = rng.permutation(names)
        half = len(order) // 2
        own, other = scores(order[:half])
        high = next(t for t in GRID if np.mean(other >= t) <= 0.001)
        low = max(t for t in GRID if np.mean(own < t) <= 0.015)
        own, other = scores(order[half:])
        rows.append((high, low, np.mean(other >= high), np.mean(own < low), np.mean((own >= low) & (own < high))))
    a = np.array(rows)

    def summary(col: int) -> dict[str, float]:
        lo, mid, hi = np.percentile(a[:, col], [2.5, 50, 97.5])
        return {"median": float(mid), "low": float(lo), "high": float(hi), "mean": float(a[:, col].mean())}

    keys = ("high", "low", "lookalike_accepted", "refused", "sent_to_review")
    return {"splits": splits, "people_per_half": len(names) // 2} | {k: summary(i) for i, k in enumerate(keys)}


def degrade(cache: Path) -> dict[str, Any]:
    rng = np.random.default_rng(SEED)
    z, v = dict(np.load(cache / "degrade.npz")), dict(np.load(cache / "vn.npz"))
    found, who = v["found"], v["person"]
    good = np.zeros(len(found), bool)
    good[np.flatnonzero(found)[clean_vn(v["r50"][found], who[found])]] = True
    e = v["r50"]
    gallery = {}
    for i in np.unique(z["source"]):
        pool = np.flatnonzero(good & (who == who[i]) & (np.arange(len(who)) != i))
        if good[i] and len(pool) >= 5:
            centre = e[rng.choice(pool, 5, replace=False)].mean(0)
            gallery[i] = centre / np.linalg.norm(centre)
    out: dict[str, Any] = {"probes": len(gallery), "kinds": {}}
    base = np.array([g @ e[i] for i, g in gallery.items()])
    out["clean"] = {str(t): float(np.mean(base >= t)) for t in (0.35, 0.45, 0.55)}
    for kind in dict.fromkeys(z["kind"].tolist()):
        rows = []
        for level in dict.fromkeys(z["level"][z["kind"] == kind].tolist()):
            k = np.flatnonzero((z["kind"] == kind) & (z["level"] == level) & np.isin(z["source"], list(gallery)))
            s = np.array([gallery[z["source"][j]] @ z["r50"][j] if z["found"][j] else -1 for j in k])
            rows.append(
                {
                    "level": level,
                    "detected": float(np.mean(z["found"][k])),
                    "median": float(np.median(s)),
                    "quality_ok": float(np.mean(z["quality"][k] >= 0.5)),
                    "accept": {str(t): float(np.mean(s >= t)) for t in (0.35, 0.45, 0.55)},
                }
            )
        out["kinds"][kind] = rows
    return out


def yaw_from(kps: np.ndarray, level: bool) -> np.ndarray:
    """Nose offset from the middle of the eyes in eye distances; `level` first undoes head tilt."""
    eyes, axis = (kps[:, 0] + kps[:, 1]) / 2, kps[:, 1] - kps[:, 0]
    d = np.maximum(np.linalg.norm(axis, axis=1), 1e-6)  # zero when no face was found
    nose = kps[:, 2] - eyes
    if not level:
        return nose[:, 0] / d
    return np.einsum("ij,ij->i", nose, axis) / d**2


def pose(cache: Path) -> dict[str, Any]:
    rng = np.random.default_rng(SEED)
    z = dict(np.load(cache / "aflw.npz"))
    ok = z["found"] & (np.abs(z["truth"]).max(1) < 99)  # the usual AFLW2000 protocol
    t, dense = -z["truth"][ok, 1], z["dense"][ok, 1]  # positive: turned to the person's left
    out: dict[str, Any] = {"images": int(ok.sum()), "estimators": {}}
    small = np.abs(t) <= 60
    forms = {"product": yaw_from(z["kps"][ok], False), "levelled": yaw_from(z["kps"][ok], True)}
    for name, y in forms.items():
        # A rigid head: tan(yaw) is proportional to the offset. One coefficient, fitted on even images.
        even = np.arange(len(t)) % 2 == 0
        fit = small & even
        grid = np.linspace(0.3, 4, 371)
        a = grid[int(np.argmin([np.mean(np.abs(np.rad2deg(np.arctan(g * y[fit])) - t[fit])) for g in grid]))]
        deg = np.rad2deg(np.arctan(a * y))
        test = small & ~even
        out["estimators"][name] = {
            "coefficient": float(a),
            "mae": float(np.mean(np.abs(deg[test] - t[test]))),
            "corr": float(np.corrcoef(np.tan(np.deg2rad(t[test])), y[test])[0, 1]),
        }
        out["estimators"][name]["turn"] = [
            {
                "cut": float(c),
                "degrees": float(np.rad2deg(np.arctan(a * c))),
                "straight_passes": float(np.mean(y[np.abs(t) < 10] > c)),
                "turn_passes": float(np.mean(np.abs(y[(np.abs(t) >= 25) & small]) > c)),
                "wrong_way": float(np.mean((np.sign(y) != np.sign(t))[(np.abs(t) >= 15) & (np.abs(y) > c)])),
            }
            for c in (0.10, 0.14, 0.18, 0.22, 0.25, 0.30, 0.35)
        ]
    out["estimators"]["dense_3d"] = {"mae": float(np.mean(np.abs(dense[small] - t[small])))}
    bins = np.arange(-60, 61, 10)
    y = forms["levelled"]
    out["curve"] = [
        {
            "degrees": float((lo + hi) / 2),
            "n": int(k.sum()),
            "median": float(np.median(y[k])),
            "p10": float(np.percentile(y[k], 10)),
            "p90": float(np.percentile(y[k], 90)),
        }
        for lo, hi in zip(bins[:-1], bins[1:], strict=True)
        if (k := (t >= lo) & (t < hi)).sum() > 5
    ]
    pick = rng.choice(np.flatnonzero(small), 700, replace=False)
    out["scatter"] = {
        "truth": t[pick].round(1).tolist(),
        "product": forms["product"][pick].round(3).tolist(),
        "levelled": y[pick].round(3).tolist(),
    }
    return out


def detector(cache: Path) -> dict[str, float]:
    """What the detector's input size changes: landmarks, and through them embeddings and head pose."""
    out = {"yaw_mae": pose(cache)["estimators"]["levelled"]["mae"]}
    for name in ("calfw", "cplfw"):
        z = dict(np.load(cache / f"{name}.npz"))
        s = np.einsum("ij,ij->i", z["r50"][z["a"]], z["r50"][z["b"]])
        s[~(z["found"][z["a"]] & z["found"][z["b"]])] = -1
        out[name] = tenfold(s, z["same"].astype(bool), z["fold"])["accuracy"]
    return out


def planar(cache: Path) -> dict[str, Any]:
    """Can one flat print be turned until the "turn your head" step accepts it?"""
    z = dict(np.load(cache / "planar.npz"))
    y = yaw_from(z["kps"], True)
    y0 = yaw_from(z["kps"], False)
    rows = []
    for cut in (0.14, 0.18, 0.22, 0.25, 0.30):
        for dist in np.unique(z["dist"]):
            for name, v in (("product", y0), ("levelled", y)):
                per = [
                    np.any(z["found"][k] & (v[k] > cut))
                    for i in np.unique(z["source"])
                    if len(k := np.flatnonzero((z["source"] == i) & (z["dist"] == dist)))
                ]
                rows.append(
                    {
                        "cut": cut,
                        "distance": float(dist),
                        "estimator": name,
                        "passes": float(np.mean(per)),
                        "ci": wilson(float(np.sum(per)), len(per)),
                        "prints": len(per),
                    }
                )
    return {"rows": rows}


def spoof(cache: Path) -> dict[str, Any]:
    z = dict(np.load(cache / "spoof.npz"))
    live = z["live"].astype(bool)
    # Index 1 is "real" in both networks.
    scores = {
        "MiniFASNetV2": z["V2"][:, 1],
        "MiniFASNetV1SE": z["V1SE"][:, 1],
        "fused": (z["V2"][:, 1] + z["V1SE"][:, 1]) / 2,
    }
    out: dict[str, Any] = {
        "live": int(live.sum()),
        "spoof": int((~live).sum()),
        "missed": int(z["missed"]),
        "models": {},
    }
    for name, s in scores.items():
        t = np.unique(np.quantile(s, np.linspace(0, 1, 2001)))
        bpcer = np.array([np.mean(s[live] < c) for c in t])
        apcer = np.array([np.mean(s[~live] >= c) for c in t])
        i = int(np.argmin(np.abs(bpcer - apcer)))
        d: dict[str, Any] = {"eer": float((apcer[i] + bpcer[i]) / 2), "threshold": float(t[i])}
        d["auc"] = float(np.searchsorted(np.sort(s[~live]), s[live]).mean() / np.sum(~live))
        for b in (0.01, 0.05, 0.10):  # how many attacks get through when few honest people are bothered
            j = int(np.flatnonzero(bpcer <= b)[-1])
            d[f"apcer@bpcer{b:g}"] = {
                "apcer": float(apcer[j]),
                "threshold": float(t[j]),
                "ci": wilson(float(np.sum(s[~live] >= t[j])), int(np.sum(~live))),
            }
        k = np.unique(np.linspace(0, len(t) - 1, 120).astype(int))
        d["curve"] = {"apcer": apcer[k].round(4).tolist(), "bpcer": bpcer[k].round(4).tolist()}
        out["models"][name] = d
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    args = ap.parse_args()
    cache = args.root.expanduser() / "cache"
    path = args.out / "results.json"
    out: dict[str, Any] = json.loads(path.read_text()) if path.exists() else {}
    small = args.root.expanduser() / "small" / "cache"
    if small.exists():  # the same photos through a 320 px detector input
        out["detector"] = {"640": detector(cache), "320": detector(small)}
    if (cache / "own.npz").exists():
        z = np.load(cache / "own.npz")
        gen, imp = all_pairs(z["r50"][z["found"]], z["person"][z["found"]])
        out["own"] = {
            "people": len(np.unique(z["person"])),
            "genuine": len(gen),
            "impostor": len(imp),
            "at": {
                str(t): {
                    "fnmr": float(np.mean(gen < t)),
                    "fnmr_ci": wilson(float(np.sum(gen < t)), len(gen)),
                    "fmr": float(np.mean(imp >= t)),
                    "fmr_ci": wilson(float(np.sum(imp >= t)), len(imp)),
                }
                for t in (NEW["low"], NEW["high"])
            },
        }
    steps = {
        "pose": ("aflw", pose),
        "planar": ("planar", planar),
        "spoof": ("spoof", spoof),
        "degrade": ("degrade", degrade),
    }
    out["benchmarks"] = benchmarks(cache)
    if (cache / "vn.npz").exists():
        out["vietnamese"], out["classroom"] = vietnamese(cache)
    for key, (file, fn) in steps.items():
        if (cache / f"{file}.npz").exists():
            out[key] = fn(cache)
    if (args.root.expanduser() / "latency.json").exists():
        out["latency"] = json.loads((args.root.expanduser() / "latency.json").read_text())
    out["thresholds"] = {"old": OLD, "new": NEW}
    args.out.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(out, separators=(",", ":")) + "\n")
    print("wrote", path, sorted(out))


if __name__ == "__main__":
    main()
