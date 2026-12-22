#!/usr/bin/env bash
# Downloads the public datasets and models of the technical report (about 3 GB) outside the repo.
#   bash eval/fetch.sh ~/attendance-eval
# Licences: LFW, CALFW, CPLFW, AFLW2000-3D and CelebA-Spoof are for research only; the InsightFace
# weights are non-commercial. Don't redistribute, and don't commit any of it.
set -euo pipefail
root=${1:?where to put the data}
mkdir -p "$root"/{data/{lfw,calfw/raw,aflw},models/antelopev2,cache} && cd "$root"
hf=https://huggingface.co

uv venv -q --allow-existing -p 3.12 .venv
uv pip install -q -p .venv 'insightface==2.2' 'onnxruntime-gpu[cuda,cudnn]' opencv-python-headless scipy pandas pyarrow \
  matplotlib huggingface_hub pillow-heif

for set in lfw calfw; do curl -fsSL -o data/$set/pairs.csv "$hf/datasets/marcelohaps/$set/resolve/main/pairs.csv"; done
curl -fsSL https://ndownloader.figshare.com/files/5976018 | tar xz -C data/lfw
curl -fsSL -o data/calfw/raw.parquet "$hf/api/datasets/marcelohaps/calfw/parquet/default/raw/0.parquet"
curl -fsSL -o data/aflw.zip https://www.kaggle.com/api/v1/datasets/download/mohamedadlyi/aflw2000-3d
unzip -qo data/aflw.zip -d data/aflw && rm data/aflw.zip
curl -fsSL -o models/antelopev2/glintr100.onnx "$hf/DIAMONIK7777/antelopev2/resolve/main/glintr100.onnx"
for net in V2 V1SE; do
  curl -fsSL -o models/MiniFASNet$net.onnx \
    "https://github.com/yakhyo/face-anti-spoofing/releases/download/weights/MiniFASNet$net.onnx"
done

.venv/bin/python - <<'P'
from pathlib import Path

import pandas as pd
from huggingface_hub import HfApi, hf_hub_download, snapshot_download

d = pd.read_parquet("data/calfw/raw.parquet")
for image, name in zip(d.image, d.source_filename, strict=True):
    Path("data/calfw/raw", Path(name).name).write_bytes(image["bytes"])
snapshot_download("deepghs/insightface", local_dir="models", allow_patterns=["buffalo_l/*.onnx", "buffalo_s/*.onnx"])
snapshot_download("marcelohaps/cplfw", repo_type="dataset", local_dir="data/cplfw", max_workers=24)
snapshot_download("fptudsc/face-celeb-vietnamese", repo_type="dataset", local_dir="data/vn")
spoof = "Ar4ikov/celebA_spoof"
shards = sorted(f for f in HfApi().list_repo_files(spoof, repo_type="dataset") if f.startswith("data/test-"))
for shard in shards[::13]:  # five of 65, spread over the whole test set
    hf_hub_download(spoof, shard, repo_type="dataset", local_dir="data/spoof")
P
echo "Done. Next: eval/README.md"
