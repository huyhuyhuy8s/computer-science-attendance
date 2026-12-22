"use client";

import { useState } from "react";
import { Frame, number, oneIn, percent, ticks } from "@components/plot";

type Props = {
  size: number;
  thresholds: number[];
  /** Share of honest students below each threshold. */
  below: number[];
  /** Share of accounts whose most similar classmate reaches each threshold. */
  lookalike: number[];
  hist: { bins: number[]; own: number[]; nearest: number[] };
  before: number;
  now: number;
};

/** Move the threshold and see what it does to a class of this size. */
export function ThresholdExplorer({ size, thresholds, below, lookalike, hist, before, now }: Props) {
  const [threshold, setThreshold] = useState(now);
  const i = thresholds.findIndex((t) => Math.abs(t - threshold) < 0.001);
  const reviewed = below[i] * size;
  const [from, to] = [hist.bins[0], hist.bins.at(-1)!];
  const top = Math.max(...hist.own, ...hist.nearest);
  const x = (v: number) => ((v - from) / (to - from)) * 100;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <p className="rounded-2xl bg-card p-5">
          <span className="block text-4xl font-semibold tracking-tight tabular-nums">{number(reviewed, 1)} bạn</span>
          <span className="text-muted-foreground">
            trong lớp {size} người đúng là mình nhưng không được nhận ngay ({percent(below[i])})
          </span>
        </p>
        <p className="rounded-2xl bg-card p-5">
          <span className="block text-4xl font-semibold tracking-tight tabular-nums">{oneIn(lookalike[i])}</span>
          <span className="text-muted-foreground">
            tài khoản bị người giống nhất trong lớp điểm danh hộ mà không bị phát hiện
          </span>
        </p>
      </div>
      <figure className="space-y-2">
        <figcaption className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <span className="flex items-center gap-2">
            <span className="size-3 rounded-sm bg-primary" /> Chính chủ
          </span>
          <span className="flex items-center gap-2">
            <span className="size-3 rounded-sm bg-destructive" /> Người giống nhất trong lớp
          </span>
        </figcaption>
        <Frame
          height="h-56"
          x={{ from, to, ticks: ticks(0, 1, 0.2, (n) => number(n)), label: "Độ giống (cosine)" }}
          y={{ from: 0, to: top, ticks: ticks(0, 0.1, 0.05, (n) => percent(n, 0)), label: "Tỉ lệ" }}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
            {(["nearest", "own"] as const).flatMap((k) =>
              hist[k].map((v, b) => (
                <rect
                  key={`${k}${hist.bins[b]}`}
                  x={x(hist.bins[b])}
                  width={(100 / hist.own.length) * 0.92}
                  y={100 - (v / top) * 100}
                  height={(v / top) * 100}
                  className={k === "own" ? "fill-primary" : "fill-destructive"}
                  opacity={0.7}
                />
              )),
            )}
          </svg>
          <span className="absolute inset-y-0 w-0.5 bg-foreground" style={{ left: `${x(threshold)}%` }} />
        </Frame>
      </figure>
      <div className="space-y-3">
        <label htmlFor="threshold" className="flex items-baseline justify-between gap-3 font-medium">
          Nhận tự động khi độ giống từ
          <output htmlFor="threshold" className="text-2xl font-semibold tabular-nums">
            {threshold.toFixed(2).replace(".", ",")}
          </output>
        </label>
        <input
          id="threshold"
          type="range"
          min={thresholds[0]}
          max={thresholds.at(-1)}
          step={0.01}
          value={threshold}
          onChange={(e) => setThreshold(Number(e.target.value))}
          className="h-11 w-full accent-primary"
        />
        <div className="flex flex-wrap gap-2">
          {[
            { value: now, label: "Đang dùng" },
            { value: before, label: "Trước khi đo" },
          ].map((p) => (
            <button
              key={p.label}
              type="button"
              aria-pressed={threshold === p.value}
              onClick={() => setThreshold(p.value)}
              className="min-h-11 rounded-full border border-input px-4 hover:bg-accent aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {p.label}: {p.value.toFixed(2).replace(".", ",")}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
