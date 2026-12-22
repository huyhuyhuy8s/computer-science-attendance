"""Step 3: how fast is the deployed face service, and how many students can it take at once?

    python eval/latency.py --url http://localhost:18000 --photo selfie.jpg --label "threads=4" --out latency.json

Closed-loop load: N clients, each sending its next photo as soon as the last answer is in. One
warm-up round is thrown away. Appends to --out, so several configurations can be compared.
"""

from __future__ import annotations

import argparse
import json
import statistics
import threading
import time
import urllib.request
from pathlib import Path


def call(url: str, body: bytes) -> float:
    t0 = time.perf_counter()
    req = urllib.request.Request(f"{url}/analyze?selfie=true", body, {"Content-Type": "application/octet-stream"})
    with urllib.request.urlopen(req, timeout=120) as r:
        assert len(json.load(r)["faces"]) == 1
    return time.perf_counter() - t0


def load(url: str, body: bytes, clients: int, seconds: float) -> dict[str, float]:
    times: list[float] = []
    stop = time.perf_counter() + seconds

    def client() -> None:
        while time.perf_counter() < stop:
            times.append(call(url, body))

    t0 = time.perf_counter()
    threads = [threading.Thread(target=client) for _ in range(clients)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    took = time.perf_counter() - t0
    q = statistics.quantiles(times, n=20)
    return {
        "clients": clients,
        "requests": len(times),
        "per_second": len(times) / took,
        "p50_ms": statistics.median(times) * 1000,
        "p95_ms": q[18] * 1000,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", required=True)
    ap.add_argument("--photo", type=Path, required=True)
    ap.add_argument("--key", default="chosen", help="chosen: what is deployed; before: what it replaced")
    ap.add_argument("--label", required=True, help="shown in the report")
    ap.add_argument("--seconds", type=float, default=8)
    ap.add_argument("--clients", type=int, nargs="+", default=[1, 2, 4, 8, 16])
    ap.add_argument("--out", type=Path, required=True)
    args = ap.parse_args()
    body = args.photo.read_bytes()
    for _ in range(5):
        call(args.url, body)
    rows = [load(args.url, body, c, args.seconds) for c in args.clients]
    for r in rows:
        print(args.label, {k: round(v, 1) for k, v in r.items()}, flush=True)
    done = json.loads(args.out.read_text()) if args.out.exists() else {}
    done[args.key] = {"label": args.label, "rows": rows}
    args.out.write_text(json.dumps(done, indent=1) + "\n")


if __name__ == "__main__":
    main()
