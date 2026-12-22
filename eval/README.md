# Đánh giá

Kết quả và phân tích: [docs/evaluation](../docs/evaluation/README.md). Thư mục này chỉ có mã, không có ảnh.

```bash
R=~/attendance-eval                      # ngoài repo
bash eval/fetch.sh $R                    # tải dữ liệu công khai, ~3 GB
export PYTHONPATH=services/ai
INSIGHTFACE_SELFIE_DET_SIZE=640 $R/.venv/bin/python eval/extract.py --root $R lfw calfw cplfw vn aflw planar spoof degrade
mkdir -p $R/small/cache && ln -sfn $R/data $R/models $R/small/   # cùng ảnh, bộ tìm mặt 320 px
INSIGHTFACE_SELFIE_DET_SIZE=320 $R/.venv/bin/python eval/extract.py --root $R/small aflw calfw cplfw
$R/.venv/bin/python eval/latency.py --url http://localhost:8000 --photo selfie.jpg --label "4 luồng" --out $R/latency.json
$R/.venv/bin/python eval/analyse.py --root $R --out apps/web/src/app/evaluation
$R/.venv/bin/python eval/plot.py --results apps/web/src/app/evaluation/results.json --out docs/evaluation/figures
```

- `extract.py` gọi thẳng `face_ai.InsightFaceEngine`, đúng mã đang chạy trong sản phẩm. Lần chạy trên GTX 1650 mất hơn
  một giờ; không có GPU thì đặt `ONNX_PROVIDERS=CPUExecutionProvider`.
- `analyse.py` dùng hạt giống cố định, chạy lại cho cùng kết quả. `results.json` chỉ chứa số liệu gộp.

## Đo trên người trong lớp

Cần nhất và còn thiếu. Xin phép từng bạn, chụp 5 đến 10 ảnh mỗi người vào vài ngày khác nhau, đặt vào
`$R/data/own/<tên bất kỳ>/*.jpg`, rồi chạy `extract.py --root $R own` và `analyse.py`. Mục `own` trong `results.json` cho
biết tỉ lệ từ chối nhầm và nhận nhầm. Xoá ảnh khi xong.
