# ADR 0008: Sinh viên tự điểm danh trên điện thoại, ghi nhận ngay

- Trạng thái: Chấp nhận (chủ dự án chọn ngày 2026-12-22)
- Tên miền và địa chỉ cụ thể bên dưới: nay là cấu hình, xem ADR 0014
- Ngày: 2026-12-22
- Bổ sung bởi: ADR 0013 (điểm danh không cần đăng nhập)
- Thay đổi: quy tắc "AI chỉ đề xuất" ở CLAUDE.md §5, chỉ cho điểm danh của sinh viên

## Bối cảnh

Trước đây chỉ giảng viên chụp ảnh lớp. Chủ dự án muốn sinh viên tự điểm danh khi đang ở trường, không cần
giảng viên xác nhận từng người, nhưng không điểm danh được từ nhà.

## Quyết định

- Điểm danh cần đủ: đúng khung giờ, vị trí trong khuôn viên 1 Võ Văn Ngân, và quét mặt trực tiếp khớp với
  khuôn mặt đã đăng ký **của chính tài khoản đó** (so 1-1). Đủ thì ghi nhận ngay `present` hoặc `late`.
- Bị chặn: mặt không khớp, rõ ràng ở ngoài trường, không cấp quyền vị trí.
- Bị gắn cờ, chỉ tính khi giảng viên duyệt: vị trí quá kém chính xác, độ khớp ở giữa hai ngưỡng, một điện
  thoại dùng cho nhiều sinh viên, không thấy trong ảnh lớp.
- Ảnh lớp là bước kiểm tra chéo tùy chọn. Không thấy trong ảnh chỉ gắn cờ, không tự đánh vắng.
- Chỉ lưu kết quả kiểm tra vị trí, không lưu tọa độ.
- Đăng ký khuôn mặt làm được ở bất cứ đâu, nhưng chặn khuôn mặt đã thuộc về bạn cùng lớp. Giữ **một** ảnh để
  giảng viên đối chiếu tại lớp, xóa khi đã xác minh hoặc sau 14 ngày. Đăng ký lại không cần duyệt nhưng gắn cờ
  để giảng viên xác minh lại.
- Chỉ điểm danh trên điện thoại; máy tính là trang quản lý.

## Phương án đã loại

- Mã QR đổi liên tục trên máy chiếu: chặn được người ở nhà tốt hơn, nhưng chủ dự án không muốn thêm bước này.

## Hệ quả

- Trình duyệt không phân biệt được vị trí thật với vị trí giả. Vị trí + khuôn mặt chỉ chặn gian lận thông
  thường; ảnh lớp là lớp kiểm tra duy nhất phát hiện người giả vị trí.
- Web không dùng được cảm biến chiều sâu của Face ID; yêu cầu quay đầu chỉ chặn được ảnh in, không chặn được
  video hay deepfake có chuẩn bị.
- Người từ chối xử lý khuôn mặt, hoặc không có điện thoại, được giảng viên điểm danh tay.
