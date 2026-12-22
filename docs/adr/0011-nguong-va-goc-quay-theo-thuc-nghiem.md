# ADR 0011: Ngưỡng nhận diện, cách ghép ảnh và bước quay đầu chọn theo thực nghiệm

- Trạng thái: Chấp nhận
- Ngày: 2026-12-22

## Bối cảnh

Ngưỡng 0,55 / 0,40 trước đây được đo trên khuôn mặt tổng hợp (ADR 0003), kèm lưu ý phải đo lại trên ảnh người thật.
Góc quay 0,14 thì chưa từng đo. Đo trên
người Việt và trên các bộ chuẩn (xem `docs/evaluation/`) cho thấy ba điều:

- Ở 0,55, 27,7% lượt điểm danh đúng người vẫn phải chờ giảng viên duyệt.
- Góc quay đo theo cạnh ảnh hiểu nghiêng đầu là quay đầu. Nghiêng một tấm ảnh in ở gần vượt được bước này 55% số lần.
- Mạng chống giả mạo MiniFASNet bỏ lọt khoảng 80% ảnh giả nếu chỉ chấp nhận làm phiền 1% người thật.

## Quyết định

- Nhận tự động từ **0,45**, từ chối dưới **0,35**, ở giữa thì giảng viên duyệt.
- So với **trung bình của 5 ảnh** đăng ký (chuẩn hoá lại), không lấy ảnh giống nhất.
- Đo góc quay **dọc theo đường nối hai mắt**, và đòi quay khoảng **23°** (0,25).
- **Không** dùng MiniFASNet, kể cả để gắn cờ.
- Bộ tìm mặt chạy ở **320 px** cho ảnh selfie thay vì 640 px: độ chính xác như nhau, phục vụ nhanh gần gấp đôi.
- Mỗi lượt điểm danh lưu điểm giống với chính mình và với bạn giống nhất, để hiệu chỉnh lại bằng số liệu thật.

## Hệ quả

- Khoảng 4% lượt đúng người không được nhận ngay, trong đó khoảng 1,2% phải quét lại. Bạn giống nhất trong lớp lọt qua
  khoảng 1 trên 4.500 tài khoản.
- Số liệu đo trên ảnh người nổi tiếng, không phải sinh viên. Phải đo lại khi có đủ lượt điểm danh thật.
- Video và khuôn mặt giả thời gian thực vẫn vượt được bước quay đầu. Ảnh lớp vẫn là lớp bảo vệ cuối.
