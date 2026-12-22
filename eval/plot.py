"""Step 4: the figures of the technical report, from results.json only.

python eval/plot.py --results apps/web/src/app/evaluation/results.json --out docs/evaluation/figures
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

CYAN, VIOLET, ORANGE, GREY, RED = "#0e7490", "#6d28d9", "#a94e08", "#7b878b", "#be123c"
NAMES = {
    "r50": ("ArcFace R50 (đang dùng)", CYAN),
    "r100": ("ArcFace R100", VIOLET),
    "mbf": ("ArcFace MobileFaceNet", ORANGE),
    "lbp": ("LBP (không học sâu)", GREY),
}
plt.rcParams.update(
    {
        "font.size": 11,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.grid": True,
        "axes.axisbelow": True,
        "grid.color": "#e3e8ea",
        "axes.titlesize": 12,
        "axes.titleweight": "bold",
        "axes.titlelocation": "left",
        "figure.dpi": 150,
        "legend.frameon": False,
        "savefig.bbox": "tight",
    }
)


ENGLISH = {
    " (đang dùng)": " (in use)",
    " (không học sâu)": " (no deep learning)",
    "Người Việt": "Vietnamese faces",
    "Chính chủ bị từ chối": "Honest students not accepted",
    "Người giống nhất bị nhận nhầm": "Most similar classmate accepted",
    "Người giống nhất trong lớp": "Most similar classmate",
    "Chính chủ": "Same person",
    "0,55 cũ": "0.55 (old)",
    "0,35": "0.35",
    "0,45": "0.45",
    "0,55": "0.55",
    "Phân bố độ giống, lớp 59 người": "Similarity scores, class of 59",
    "Tỉ lệ ảnh in lọt qua": "Share of prints accepted",
    "Tỉ lệ": "Share",
    "Cosine": "Cosine similarity",
    "Cách ghép 5 ảnh đăng ký": "Combining the enrolment photos",
    "Ảnh giống nhất trong 5": "Best of 5 photos",
    "Trung bình 5 ảnh": "Mean of 5 photos",
    "Chỉ 1 ảnh": "One photo",
    "Theo cạnh ảnh (cũ)": "Image axis (old)",
    "Theo đường mắt": "Eye line",
    "Góc quay thật (độ)": "True yaw (degrees)",
    "Độ lệch mũi / khoảng cách mắt": "Nose offset / eye distance",
    "Ảnh in nghiêng vượt bước quay đầu": "Tilted prints passing the turn check",
    "Ngưỡng quay": "Turn threshold",
    "đang dùng, cách": "eye line, distance",
    "cũ, cách": "image axis, distance",
    " lần bề rộng ảnh": " print widths",
    "Thiếu sáng": "Dark (gain)",
    "Dư sáng": "Over-exposed (gain)",
    "Mất nét": "Defocus (sigma, px)",
    "Rung tay": "Motion blur (px)",
    "Nhiễu": "Noise (sigma)",
    "Nén JPEG": "JPEG quality",
    "Mặt nhỏ (px)": "Face width (px)",
    "Che từ cằm": "Covered from chin (share)",
    "Tìm thấy mặt": "Face found",
    "Nhận ngay": "Accepted",
    "Ngưỡng cũ": "Old threshold",
    "Chống giả mạo thụ động, CelebA-Spoof": "Passive anti-spoofing, CelebA-Spoof",
    "người thật bị chặn": "genuine blocked",
    "ảnh giả lọt qua": "attacks accepted",
    "Kết hợp": "Combined",
    "Thời gian trả lời theo tải": "Response time under load",
    "Yêu cầu cùng lúc": "Concurrent requests",
    "Đầu vào": "Input",
    "trung vị": "median",
}


def translate() -> None:
    """The figures are labelled in Vietnamese; the English paper uses the same ones."""
    for text in plt.gcf().findobj(matplotlib.text.Text):
        label = text.get_text()
        for vi in sorted(ENGLISH, key=len, reverse=True):
            label = label.replace(vi, ENGLISH[vi])
        text.set_text(label)


def distributions(r: dict[str, Any], ax: list[Any]) -> None:
    c, t = r["classroom"], r["thresholds"]
    b = np.array(c["hist"]["bins"])
    ax[0].bar(b[:-1], c["hist"]["own"], np.diff(b), align="edge", color=CYAN, alpha=0.75, label="Chính chủ")
    ax[0].bar(
        b[:-1],
        c["hist"]["nearest"],
        np.diff(b),
        align="edge",
        color=RED,
        alpha=0.65,
        label="Người giống nhất trong lớp",
    )
    for name, x, style in (
        ("0,35", t["new"]["low"], ":"),
        ("0,45", t["new"]["high"], "-"),
        ("0,55 cũ", t["old"]["high"], "--"),
    ):
        ax[0].axvline(x, color="#111", ls=style, lw=1.4)
        ax[0].text(
            x - 0.008, 0.97, name, transform=ax[0].get_xaxis_transform(), ha="right", va="top", rotation=90, fontsize=9
        )
    ax[0].set(title="Phân bố độ giống, lớp 59 người", xlabel="Cosine", ylabel="Tỉ lệ", ylim=(0, 0.2))
    ax[0].legend(fontsize=9, loc="upper center", bbox_to_anchor=(0.5, -0.16), ncol=2)
    for key, label, color in (
        ("best_of_5", "Ảnh giống nhất trong 5", ORANGE),
        ("mean_of_5", "Trung bình 5 ảnh (đang dùng)", CYAN),
        ("one_photo", "Chỉ 1 ảnh", GREY),
    ):
        m = c["template"][key]
        k = np.array(m["friend"]) > 3e-5
        ax[1].plot(np.array(m["friend"])[k], np.array(m["refuse"])[k], color=color, lw=2, label=label)
    ax[1].set(
        xscale="log",
        yscale="log",
        title="Cách ghép 5 ảnh đăng ký",
        xlabel="Người giống nhất bị nhận nhầm",
        ylabel="Chính chủ bị từ chối",
    )
    ax[1].legend(fontsize=9)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--results", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--english", action="store_true")
    args = ap.parse_args()
    r: dict[str, Any] = json.loads(args.results.read_text())
    args.out.mkdir(parents=True, exist_ok=True)

    def save(name: str) -> None:
        if args.english:
            translate()
        plt.savefig(args.out / f"{name}.png")
        plt.close()

    _, ax = plt.subplots(1, 2, figsize=(11, 4))
    distributions(r, list(ax))
    save("1-thresholds")

    _, ax = plt.subplots(1, 4, figsize=(15, 3.8), sharey=True)
    sets = [(k.upper(), r["benchmarks"][k]["models"]) for k in ("lfw", "calfw", "cplfw")]
    for a, (title, models) in zip(ax, [*sets, ("Người Việt", r["vietnamese"]["models"])], strict=True):
        for k, (label, color) in NAMES.items():
            a.plot(models[k]["curve"]["fmr"], models[k]["curve"]["tar"], color=color, lw=2, label=label)
        a.set(xscale="log", xlim=(1e-6 if title == "Người Việt" else 3e-4, 1), title=title, xlabel="FMR")
    ax[0].set_ylabel("TAR")
    ax[0].legend(fontsize=8, loc="lower right")
    save("2-roc")

    p = r["pose"]
    _, ax = plt.subplots(1, 3, figsize=(15, 4))
    for a, k, title, color in (
        (ax[0], "product", "Theo cạnh ảnh (cũ)", ORANGE),
        (ax[1], "levelled", "Theo đường mắt (đang dùng)", CYAN),
    ):
        a.scatter(p["scatter"]["truth"], p["scatter"][k], s=5, color=color, alpha=0.5)
        a.set(
            ylim=(-1, 1),
            title=f"{title}: MAE {p['estimators'][k]['mae']:.1f}°",
            xlabel="Góc quay thật (độ)",
            ylabel="Độ lệch mũi / khoảng cách mắt",
        )
    for est, color, ls in (("product", ORANGE, "--"), ("levelled", CYAN, "-")):
        for d, marker in ((1.0, "o"), (4.0, "s")):
            rows = [x for x in r["planar"]["rows"] if x["estimator"] == est and x["distance"] == d]
            ax[2].plot(
                [x["cut"] for x in rows],
                [x["passes"] for x in rows],
                color=color,
                ls=ls,
                marker=marker,
                label=f"{'cũ' if est == 'product' else 'đang dùng'}, cách {d:g} lần bề rộng ảnh",
            )
    ax[2].set(
        title="Ảnh in nghiêng vượt bước quay đầu", xlabel="Ngưỡng quay", ylabel="Tỉ lệ ảnh in lọt qua", ylim=(0, None)
    )
    ax[2].legend(fontsize=8)
    save("3-head-turn")

    kinds = {
        "dark": "Thiếu sáng",
        "bright": "Dư sáng",
        "blur": "Mất nét",
        "motion": "Rung tay",
        "noise": "Nhiễu",
        "jpeg": "Nén JPEG",
        "small": "Mặt nhỏ (px)",
        "cover": "Che từ cằm",
    }
    _, ax = plt.subplots(2, 4, figsize=(15, 6.5), sharey=True)
    for a, (k, title) in zip(ax.flat, kinds.items(), strict=True):
        rows = r["degrade"]["kinds"][k]
        x = range(len(rows))
        a.plot(x, [q["detected"] for q in rows], color=GREY, marker="o", label="Tìm thấy mặt")
        a.plot(x, [q["accept"]["0.45"] for q in rows], color=CYAN, marker="o", label="Nhận ngay (0,45)")
        a.plot(x, [q["accept"]["0.55"] for q in rows], color=ORANGE, marker="o", ls="--", label="Ngưỡng cũ (0,55)")
        a.set(title=title, ylim=(0, 1.03))
        a.set_xticks(list(x), [f"{q['level']:g}" for q in rows])
    ax[0, 0].legend(fontsize=8, loc="lower left")
    plt.tight_layout()
    save("4-degradation")

    _, ax = plt.subplots(1, 2, figsize=(11, 4))
    for (k, m), color in zip(r["spoof"]["models"].items(), (CYAN, ORANGE, VIOLET), strict=True):
        ax[0].plot(
            m["curve"]["bpcer"],
            m["curve"]["apcer"],
            color=color,
            lw=2,
            label=f"{'Kết hợp' if k == 'fused' else k}, EER {m['eer']:.1%}",
        )
    ax[0].set(
        title="Chống giả mạo thụ động, CelebA-Spoof",
        xlabel="BPCER (người thật bị chặn)",
        ylabel="APCER (ảnh giả lọt qua)",
        xlim=(0, 0.6),
    )
    ax[0].legend(fontsize=9)
    for k, color in (("before", ORANGE), ("chosen", CYAN)):
        c = r["latency"][k]
        ax[1].plot(
            [q["clients"] for q in c["rows"]],
            [q["p50_ms"] for q in c["rows"]],
            color=color,
            marker="o",
            label=f"{c['label']}, trung vị",
        )
        ax[1].plot(
            [q["clients"] for q in c["rows"]],
            [q["p95_ms"] for q in c["rows"]],
            color=color,
            marker="o",
            ls=":",
            label=f"{c['label']}, 95%",
        )
    ax[1].set(
        title="Thời gian trả lời theo tải", xlabel="Yêu cầu cùng lúc", ylabel="ms", xticks=[1, 4, 8, 16], ylim=(0, None)
    )
    ax[1].legend(fontsize=9)
    save("5-spoof-and-load")
    print("figures in", args.out)


if __name__ == "__main__":
    main()
