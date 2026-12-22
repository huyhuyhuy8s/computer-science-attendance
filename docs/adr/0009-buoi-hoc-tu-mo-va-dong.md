# ADR 0009: Buổi học tự mở và đóng theo lịch

- Trạng thái: Chấp nhận (chủ dự án chọn ngày 2026-12-22)
- Ngày: 2026-12-22
- Thay thế một phần: ADR 0004 (câu "không tạo trước buổi học từ lịch và không tự chốt buổi")

## Bối cảnh

Sinh viên tự điểm danh (ADR 0008) thì không thể phụ thuộc vào việc giảng viên nhớ bấm mở buổi.

## Quyết định

- Buổi theo lịch nhận điểm danh từ 30 phút trước giờ học. Đến 10 phút sau giờ học: `present`; từ 10 đến 30
  phút: `late`; sau đó đóng. Hai mốc sau chỉnh được theo lớp.
- Khi đóng, sinh viên chưa điểm danh thành `absent`; người có đơn nghỉ đã duyệt thành `excused`.
- Nếu **không ai** điểm danh, không đánh vắng ai và hỏi giảng viên buổi học có diễn ra không, phòng khi quên
  đánh dấu nghỉ.
- Giảng viên sửa được kết quả sau khi đóng, bắt buộc có lý do. Sinh viên thấy ai sửa và vì sao.

## Hệ quả

- Lịch học sai thì kết quả sai: giảng viên phải nhập lịch và đánh dấu buổi nghỉ / dời.
- "Đóng buổi" chỉ có nghĩa là không nhận điểm danh nữa, không còn là khóa kết quả.
