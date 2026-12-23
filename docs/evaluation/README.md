# Đánh giá kỹ thuật: điểm danh bằng khuôn mặt cho lớp 59 người Việt

Bản tương tác: trang `/evaluation` của ứng dụng. Số liệu gốc:
[`results.json`](../../apps/web/src/app/evaluation/results.json). Chạy lại: [`eval/README.md`](../../eval/README.md).

## Tóm tắt

| Câu hỏi | Trả lời | Hệ quả trong sản phẩm |
|---|---|---|
| Mô hình có tốt như công bố không? | Có. LFW 99,83%, đúng bằng số InsightFace công bố | Tin được bộ đo |
| Có tốt như vậy với người Việt không? | Không. Ở ngưỡng 0,35, nhận nhầm nhiều gấp 23 lần LFW | Chọn ngưỡng trên người Việt |
| Ngưỡng 0,55 ban đầu có hợp lý không? | Không. 27,7% người đúng phải chờ duyệt | Đổi thành 0,45 và 0,35: còn 4,0% |
| Dùng 5 ảnh đăng ký thế nào? | Lấy trung bình tốt hơn lấy ảnh giống nhất, 3,7% so với 6,1% ở cùng mức an toàn | Đổi luật so khớp |
| Bước quay đầu có đo đúng không? | Sai số 8,3°, vì nghiêng đầu bị hiểu là quay | Đo theo đường nối hai mắt, còn 4,5° |
| Ảnh in có vượt được bước đó không? | Có, 55% nếu nghiêng ảnh ở gần | Đòi quay 23°, còn 8% |
| Có nên thêm mạng chống giả mạo không? | Không. Bỏ lọt 80% ảnh giả khi BPCER 1% | Không thêm, ghi rõ giới hạn |
| Bỏ đăng nhập, để hệ thống tự nhận ra người có an toàn không? | Có, nếu chỉ tìm trong lớp đang mở: 0 trên 177.000 bị nhầm sang bạn khác | Điểm danh không cần tài khoản |
| Cả lớp vào cùng lúc có chịu được không? | 13,8 ảnh/giây trên CPU, tăng 86% nhờ bộ tìm mặt 320 px | Đổi cấu hình |

Đóng góp chính không phải mô hình, vốn dùng lại, mà là **đo đúng bối cảnh sử dụng rồi sửa sản phẩm theo kết quả**
([ADR 0013](../adr/0013-diem-danh-khong-can-dang-nhap.md), [ADR 0011](../adr/0011-nguong-va-goc-quay-theo-thuc-nghiem.md)).

## 1. Bài toán và quy trình xử lý

Sinh viên tự điểm danh trên điện thoại. Khi đã đăng nhập, đây là bài toán **xác thực 1:1** (so với chính tài khoản đó).
Khi không đăng nhập, đây là **nhận dạng 1:N tập mở** trong các lớp đang mở (mục 3.7). Ngoài ra có hai phép so
trong phạm vi lớp: khuôn mặt đăng ký có trùng bạn cùng lớp không, và ảnh lớp có ai. Hai loại lỗi có giá khác nhau:

- **Nhận nhầm** (FMR): người khác điểm danh hộ được. Hỏng mục đích của hệ thống.
- **Từ chối nhầm** (FNMR): người có mặt phải chờ giảng viên. Phiền, nhưng sửa được.

```mermaid
flowchart LR
  A[Ảnh điện thoại] --> B[SCRFD-10G<br/>khung mặt, 5 điểm mốc]
  B --> C[Căn chỉnh<br/>112 x 112]
  C --> D[ArcFace R50<br/>vector 512 chiều]
  B --> E[Góc quay đầu<br/>từ 5 điểm mốc]
  D --> F{Cosine với<br/>trung bình 5 ảnh}
  F -->|từ 0,45| G[Nhận ngay]
  F -->|0,35 đến 0,45| H[Giảng viên duyệt]
  F -->|dưới 0,35| I[Quét lại]
```

**SCRFD** [2] phân bổ lại mẫu huấn luyện và khối lượng tính cho mặt nhỏ, nên chạy được trên CPU. **ArcFace** [1] thêm biên
góc $m$ vào softmax trên mặt cầu:

$$L=-\log\frac{e^{s\cos(\theta_{y}+m)}}{e^{s\cos(\theta_{y}+m)}+\sum_{j\ne y}e^{s\cos\theta_j}}$$

Vì huấn luyện trực tiếp trên góc, cosine giữa hai vector đã chuẩn hoá là thước đo đúng khi so khớp, và một ngưỡng dùng
chung cho mọi người là có cơ sở. Trọng số `w600k_r50` huấn luyện trên WebFace600K, tập con của WebFace260M [3].

## 2. Phương pháp đo

- **Đo đúng mã đang chạy.** `eval/extract.py` gọi lớp `InsightFaceEngine` của sản phẩm. Một phép kiểm trong mã dừng
  chương trình nếu vector của bộ đo lệch với vector của sản phẩm.
- **Chỉ số** theo ISO/IEC 19795-1 (FMR, FNMR) và ISO/IEC 30107-3 (APCER, BPCER). Ảnh không tìm thấy mặt tính là từ chối,
  không bị bỏ qua.
- **Khoảng tin cậy 95%.** Tỉ lệ dùng khoảng Wilson. FMR dùng bootstrap **theo người**, vì các cặp có chung một người không
  độc lập.
- **Chọn ngưỡng và kiểm tra ngưỡng trên hai nhóm người khác nhau**, lặp 20 lần.

| Dữ liệu | Dùng để | Quy mô |
|---|---|---|
| LFW | Đối chiếu với số công bố | 13.233 ảnh, 6.000 cặp chuẩn, 87 triệu cặp khác người |
| CALFW [8], CPLFW | Khác tuổi, khác góc mặt | 6.000 cặp mỗi bộ |
| Người Việt nổi tiếng [9] | Chọn ngưỡng, mô phỏng lớp học | 8.557 ảnh, 224 người, 32 triệu cặp khác người |
| AFLW2000-3D [5] | Góc quay đầu có nhãn 3D | 2.000 ảnh |
| CelebA-Spoof [6] | Ảnh giả | 1.297 thật, 3.256 giả, lấy đều từ tập test |

### Một lỗi đo đã tìm ra

Lần chạy đầu LFW chỉ đạt 97,25%, thấp hơn công bố 2,6 điểm. Tìm nguyên nhân thay vì ghi lại con số: 157 trong 164 cặp sai
là do chọn nhầm người đứng cạnh, vì bộ đo lấy mặt to nhất còn LFW gán nhãn mặt ở giữa. Sửa xong được 99,83%, khớp công bố.

## 3. Kết quả

### 3.1. Mô hình: LFW không đủ để chọn

![ROC của bốn cách mô tả khuôn mặt trên bốn bộ dữ liệu](figures/2-roc.png)

| Mô hình | LFW | CALFW | CPLFW | Người Việt, TAR ở FMR 10⁻⁵ | Người Việt, EER |
|---|--:|--:|--:|--:|--:|
| **ArcFace R50 (đang dùng)** | 99,83 ± 0,18 | 95,72 ± 1,12 | 95,72 ± 0,93 | **81,3%** | 1,27% |
| ArcFace R100, Glint360K | 99,80 ± 0,20 | 95,92 ± 1,12 | 95,50 ± 1,49 | 85,2% | 1,16% |
| MobileFaceNet [7] | 99,55 ± 0,33 | 94,47 ± 0,82 | 91,42 ± 1,41 | 43,3% | 4,08% |
| LBP, không học sâu [10] | 66,03 ± 1,37 | 54,67 ± 1,95 | 49,98 ± 2,80 | 0,5% | 44,4% |

Trên LFW, MobileFaceNet chỉ kém R50 0,3 điểm. Trên người Việt nó bỏ sót gấp ba. Chọn theo LFW sẽ chọn sai. R100 tốt hơn
R50 gần 4 điểm nhưng tính vector chậm hơn khoảng 1,8 lần (35 so với 19 ms trên GTX 1650, đo sơ bộ 10 lần khi máy đang bận), nên chưa đổi; đây là hướng nâng cấp rõ
ràng nếu chạy GPU.

**Chênh lệch theo nhóm người.** Cùng mô hình, cùng ngưỡng 0,35: FMR trên LFW là 5,8 × 10⁻⁶, trên người Việt là
1,3 × 10⁻⁴ (0,9 đến 1,9 × 10⁻⁴), gấp 23 lần. NIST [4] đo 189 thuật toán và thấy FMR giữa các nhóm thường chênh 10 đến hơn
100 lần, và khuyên đơn vị vận hành tự đo thuật toán của mình. InsightFace cũng công bố chính mô hình này đạt 94,7% với người
da trắng nhưng 75,0% với người Đông Á. Một phần chênh lệch ở đây là do bộ người Việt đồng nhất hơn LFW, nhưng lớp học cũng
đồng nhất như vậy.

### 3.2. Ngưỡng: mô phỏng 6.000 lớp 59 người

Mỗi lớp lấy ngẫu nhiên 59 người, mỗi người 5 ảnh đăng ký và 1 ảnh điểm danh. "Người giống nhất" là trường hợp xấu nhất:
trong 58 bạn cùng lớp, chọn đúng người có khuôn mặt giống bạn nhất để điểm danh hộ.

![Phân bố độ giống và cách ghép ảnh](figures/1-thresholds.png)

| Ngưỡng nhận tự động | Người đúng không được nhận ngay | Người giống nhất lọt qua |
|---|--:|--:|
| 0,55, ảnh giống nhất trong 5 (ban đầu) | 27,7% | 0,002% |
| 0,45, ảnh giống nhất trong 5 | 6,3% | 0,027% |
| **0,45, trung bình 5 ảnh (đang dùng)** | **4,0%** | **0,022%, khoảng 1 trên 4.500** |
| 0,45, chỉ 1 ảnh đăng ký | 30,0% | 0,006% |

- **Ngưỡng ban đầu.** 0,55 / 0,40 mới chỉ được thử trên khuôn mặt tổng hợp DigiFace-1M
  ([ADR 0003](../adr/0003-so-khop-theo-tung-anh.md)), nơi mọi ngưỡng từ 0,40 đều nhận nhầm 0. ADR đó đã lưu ý phải đo lại
  trên người thật; phần này làm việc đó.
- **Chọn ngưỡng.** Chính sách, đặt ra sau khi đã xem kết quả sơ bộ trên cả bộ dữ liệu: người giống nhất lọt qua không quá 1 trên 1.000, từ chối nhầm không quá
  1,5%. Trên 20 lần chia đôi, ngưỡng trên nằm trong 0,42 đến 0,45, ngưỡng dưới trong 0,33 đến 0,39. Trên nhóm người
  **chưa dùng để chọn**, lọt qua 0,08% (0,01 đến 0,15%) và từ chối 1,4% (0,6 đến 2,4%). Phép chia đôi cho biết lựa chọn
  có giữ được trên người khác không, không phải một kiểm định đăng ký trước. Hệ thống lấy 0,45 và 0,35, làm tròn
  về phía ít nhận tự động hơn và ít từ chối thẳng hơn.
- **Trung bình 5 ảnh.** So ở cùng mức an toàn (người giống nhất lọt qua 0,03%): 3,7% so với 6,1%. Trung bình khử nhiễu riêng
  của từng ảnh, còn lấy ảnh giống nhất cho người lạ năm cơ hội để giống.
- **Đáng quét nhiều ảnh.** Một ảnh đăng ký khiến 30% phải chờ duyệt. Đây là lý do giữ bước quét 5 hướng.
- **Chặn đăng ký trùng.** Ở 0,45, khoảng 1,3% số lớp có một người bị báo trùng nhầm với bạn khác.

### 3.3. Quay đầu và ảnh in

Góc quay tính từ vị trí mũi so với hai mắt. Công thức cũ lấy độ lệch theo trục ngang của ảnh nên nghiêng đầu cũng tạo ra
"góc quay". Công thức mới chiếu lên đường nối hai mắt:

$$y=\frac{(p_{mũi}-p_{giữa\ mắt})\cdot(p_{mắt\ phải}-p_{mắt\ trái})}{\lVert p_{mắt\ phải}-p_{mắt\ trái}\rVert^2},\qquad \text{góc}\approx\arctan(1{,}7\,y)$$

![Góc quay đo được và ảnh in vượt qua](figures/3-head-turn.png)

| Cách đo | Sai số trung bình (góc quay đến 60°) | Mặt thẳng bị coi là đã quay |
|---|--:|--:|
| Theo cạnh ảnh, ngưỡng 0,14 (ban đầu) | 8,3° | 9,9% |
| **Theo đường mắt, ngưỡng 0,25 (đang dùng)** | **4,5°** | **0,1%** |
| Mạng 3D 68 điểm của InsightFace | 5,0° | |

Hệ số 1,7 tìm trên một nửa số ảnh, sai số đo trên nửa còn lại.

**Tấn công bằng ảnh in.** Một tấm phẳng không quay được, nhưng nghiêng nó sát camera thì phối cảnh kéo lệch mũi. Mô phỏng
150 ảnh in nghiêng từ -60° đến 60°, camera cách một lần bề rộng ảnh: 55% (47 đến 62%) vượt cách kiểm tra cũ, 8% (5 đến 13%)
vượt cách mới. Cái giá: chỉ 88% người đã quay từ 25° trở lên đạt ngay, số còn lại phải quay thêm một chút. Vòng tiến độ trên
màn hình cho biết cần quay thêm.

### 3.4. Mạng chống giả mạo: kết quả âm

MiniFASNet, đã huấn luyện sẵn và có giấy phép Apache-2.0, đo trên CelebA-Spoof, bộ dữ liệu nó chưa từng thấy.

![Chống giả mạo và thời gian trả lời](figures/5-spoof-and-load.png)

| Mạng | EER | APCER khi BPCER 1% | APCER khi BPCER 5% |
|---|--:|--:|--:|
| MiniFASNetV2 | 26,2% | 79,6% | 62,7% |
| MiniFASNetV1SE | 29,5% | 80,9% | 68,9% |
| Kết hợp | 27,4% | 79,9% | 62,7% |

Muốn chặn được một nửa ảnh giả phải làm phiền 10% người thật. Với 59 người mỗi buổi, đó là 6 cảnh báo sai, và giảng viên sẽ
sớm bỏ qua mọi cảnh báo. Không đưa vào sản phẩm. Nhóm tác giả CelebA-Spoof [6] cũng ghi nhận các phương
pháp hiện có khó áp dụng ra tình huống thực tế; tổng quan lĩnh vực ở [11].

### 3.5. Ảnh chụp xấu

![Tỉ lệ nhận ra khi ảnh xấu dần](figures/4-degradation.png)

372 ảnh người Việt, 8 kiểu làm xấu. Ảnh gốc được nhận ngay 96%.

- **Thiếu sáng ít hại hơn dư sáng.** Còn 15% độ sáng vẫn nhận 90%, nhưng tăng gấp đôi độ sáng chỉ còn 59% vì chi tiết bị cháy.
- **Mặt nhỏ chịu được tới 40 px** (92%). Đây là cỡ mặt tối thiểu nên có trong ảnh lớp.
- **Che từ cằm lên 40% ảnh** còn 42%. Khẩu trang làm hệ thống không dùng được, nên màn hình quét yêu cầu bỏ ra.

### 3.6. Tốc độ

Tải khép kín 15 giây mỗi mức, gửi thẳng vào dịch vụ nhận diện, máy chủ thật, CPU i7-10750H, ảnh 896 × 1200.

| Đầu vào bộ tìm mặt | CALFW | CPLFW | Sai số góc quay | 1 yêu cầu | 16 yêu cầu cùng lúc | Tối đa |
|---|--:|--:|--:|--:|--:|--:|
| 640 px | 95,72% | 95,72% | 4,50° | 170 ms | 2.048 ms | 7,4 ảnh/giây |
| **320 px (đang dùng)** | 95,88% | 95,83% | 4,56° | **121 ms** | **1.163 ms** | **13,8 ảnh/giây** |

Một lượt điểm danh gửi khoảng 8 ảnh, nên máy phục vụ được chừng 1,7 người mỗi giây. Nếu cả 59 người bấm cùng một lúc, người
cuối xong sau khoảng 35 giây (ước tính từ hai con số trên, chưa đo với 59 điện thoại). Số luồng ONNX hầu như không ảnh
hưởng, vì CPU đã đầy.

### 3.7. Nhận dạng không cần đăng nhập (1:N tập mở)

Ai cũng quét được, hệ thống tìm xem đó là ai. Mỗi vòng (3.000 vòng) lấy ngẫu nhiên N sinh viên đã đăng ký, mỗi người 5 ảnh
đăng ký và 1 ảnh quét; những người còn lại trong bộ dữ liệu đóng vai người lạ. Ngưỡng 0,45. *Khoảng cách* là mức mà người
giống nhất phải hơn người giống nhì.

| Lớp mở cùng lúc | Khoảng cách | Nhận ra ngay | Nhầm sang bạn khác | Người lạ lọt qua |
|---|--:|--:|--:|--:|
| 1 lớp, 59 người | 0 | 96,1% | 3 trên 177.000 | 0,025% |
| **1 lớp, 59 người** | **0,1** | **96,1%** | **0 trên 177.000** | **0,024%, khoảng 1 trên 4.200** |
| 2 lớp, 118 người | 0,1 | 96,0% | 1 trên 354.000 | 0,045%, khoảng 1 trên 2.200 |
| 3 lớp, 177 người | 0,1 | 96,0% | 7 trên 531.000 | 0,073%, khoảng 1 trên 1.400 |

- **Người lạ lọt qua tăng gần tỉ lệ thuận với số người được tìm.** Tìm trên toàn trường sẽ không an toàn. Phạm vi các lớp
  đang mở là điều kiện để cách này dùng được.
- **Khoảng cách 0,1 gần như miễn phí**: mất thêm 0,03 điểm phần trăm số người được nhận ngay, đổi lại gần như hết nhầm bạn.
- 4% còn lại được yêu cầu quét lại, không chuyển cho giảng viên.
- Các vòng dùng lại cùng 218 người, nên số lượt không phải số người độc lập, và "0 trên 177.000" không có nghĩa là
  không bao giờ xảy ra. Anh em sinh đôi học cùng lớp chưa được đo; hai người giống nhau gần bằng nhau sẽ bị yêu cầu đăng nhập.

## 4. So với các hệ thống điểm danh khác

| Hệ thống | Đánh giá đã công bố |
|---|---|
| Đại học FPT, 2024 [12] | VGGFace + CNN đạt 89,15% trên VN-Celeb; Inception-ResNet-v2 đạt 87,5% trên LFW |
| KSII TIIS, 2022 [13] | Quét mặt thẳng và quay 30 đến 45°. Chính xác 92%, precision 100%, recall 90% |
| Tổng quan LBPH và CNN, 2023 [14] | So sánh các thuật toán cho lớp học |

Lấy từ tóm tắt và trích đoạn, chưa đọc toàn văn. Các con số không so trực tiếp với nhau được vì dữ liệu và chỉ số khác nhau.
Hai bài đầu gần nhất với đề tài: một bài đo trên người Việt, một bài cũng quét nhiều góc mặt. Trọng tâm của nghiên cứu này
là đo theo tình huống lớp học (người giống nhất trong 58 bạn), đo chính bước chống giả mạo, và công bố cả kết quả âm.

## 5. Giới hạn

1. **Chưa đo trên sinh viên thật.** Đây là thiếu sót lớn nhất. Người nổi tiếng có ảnh trải nhiều năm, trang điểm, sân khấu.
   `eval/README.md` có sẵn cách đo trên bạn cùng lớp đã đồng ý. Ứng dụng cũng ghi điểm giống của mỗi lượt để hiệu chỉnh lại.
2. **Đã loại 591 ảnh (6,9%) có vẻ gán nhầm tên**, bằng chính mô hình đang đo, nên kết quả nghiêng về phía đẹp. Giữ lại hết thì
   11,2% thay vì 4,0% không được nhận ngay. Sự thật nằm giữa hai số này. Ba cặp tên trùng một người được gộp lại.
3. **218 người đủ ảnh để mô phỏng.** 6.000 lớp dùng lại cùng những người đó, nên "1 trên 4.500" chỉ đúng về bậc độ lớn.
4. **5 ảnh đăng ký trong mô phỏng là ảnh bất kỳ**, còn sản phẩm quét 5 hướng trong một lần.
5. **Ảnh in là mô phỏng hình học.** Chưa in ảnh thật, chưa thử màn hình, và video quay sẵn vẫn vượt được bước quay đầu.
6. **Vị trí có thể bị giả.** Chỉ ảnh lớp phát hiện được, và phần đối chiếu ảnh lớp chưa được đo với một lớp thật.
7. **Không biết giới tính, tuổi, vùng miền** trong bộ người Việt, nên chưa kiểm tra được công bằng giữa các nhóm. NIST thấy
   nữ bị nhận nhầm nhiều hơn nam.
8. **Trọng số InsightFace chỉ dùng phi thương mại.** Vector khuôn mặt vẫn là dữ liệu nhạy cảm: đã có nghiên cứu dựng lại ảnh
   từ vector [15].

## 6. Hướng tiếp theo

Theo thứ tự đáng làm: đo trên 15 đến 20 bạn cùng lớp đã đồng ý; đo đối chiếu ảnh lớp trong phòng học thật; đổi sang R100 nếu
chạy GPU; thử chống giả mạo dùng nhiều khung hình liên tiếp thay vì một ảnh.

## Tài liệu tham khảo

1. J. Deng, J. Guo, J. Yang, N. Xue và cộng sự. *ArcFace: Additive Angular Margin Loss for Deep Face Recognition*. [arXiv:1801.07698](https://arxiv.org/abs/1801.07698)
2. J. Guo, J. Deng, A. Lattas, S. Zafeiriou. *Sample and Computation Redistribution for Efficient Face Detection*. [arXiv:2105.04714](https://arxiv.org/abs/2105.04714)
3. Z. Zhu và cộng sự. *WebFace260M: A Benchmark Unveiling the Power of Million-Scale Deep Face Recognition*. [arXiv:2103.04098](https://arxiv.org/abs/2103.04098)
4. P. Grother, M. Ngan, K. Hanaoka. *Face Recognition Vendor Test Part 3: Demographic Effects*. [NISTIR 8280](https://doi.org/10.6028/NIST.IR.8280), 2019
5. X. Zhu, Z. Lei, X. Liu, H. Shi, S. Z. Li. *Face Alignment Across Large Poses: A 3D Solution*. [arXiv:1511.07212](https://arxiv.org/abs/1511.07212)
6. Y. Zhang và cộng sự. *CelebA-Spoof: Large-Scale Face Anti-Spoofing Dataset with Rich Annotations*. [arXiv:2007.12342](https://arxiv.org/abs/2007.12342)
7. S. Chen, Y. Liu, X. Gao, Z. Han. *MobileFaceNets: Efficient CNNs for Accurate Real-Time Face Verification on Mobile Devices*. [arXiv:1804.07573](https://arxiv.org/abs/1804.07573)
8. T. Zheng, W. Deng, J. Hu. *Cross-Age LFW*. [arXiv:1708.08197](https://arxiv.org/abs/1708.08197). CPLFW: [trang dữ liệu](http://whdeng.cn/CPLFW/index.html)
9. *face-celeb-vietnamese*. [Hugging Face](https://huggingface.co/datasets/fptudsc/face-celeb-vietnamese), Apache-2.0
10. T. Ahonen, A. Hadid, M. Pietikäinen. *Face Description with Local Binary Patterns*. [IEEE TPAMI 2006](https://doi.org/10.1109/TPAMI.2006.244)
11. Z. Yu và cộng sự. *Deep Learning for Face Anti-Spoofing: A Survey*. [arXiv:2106.14948](https://arxiv.org/abs/2106.14948)
12. Le và cộng sự. *Deep Learning Based Attendance Check System At FPT University*. [ICIIT 2024](https://doi.org/10.1145/3654522.3654584)
13. *Web-based University Classroom Attendance System Based on Deep Learning Face Recognition*. [KSII TIIS 2022](https://doi.org/10.3837/tiis.2022.02.008)
14. Budiman và cộng sự. *Student attendance with face recognition (LBPH or CNN): Systematic literature review*. [Procedia Computer Science 2023](https://doi.org/10.1016/j.procs.2022.12.108)
15. G. Mai, K. Cao, P. C. Yuen, A. K. Jain. *On the Reconstruction of Face Images from Deep Face Templates*. [arXiv:1703.00832](https://arxiv.org/abs/1703.00832)

Số công bố của `buffalo_l`: [InsightFace model zoo](https://github.com/deepinsight/insightface/blob/master/model_zoo/README.md).
