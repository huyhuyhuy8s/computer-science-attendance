# ADR 0013: Điểm danh không cần đăng nhập

- Trạng thái: Chấp nhận (chủ dự án đề xuất ngày 2026-12-23)
- Ngày: 2026-12-23
- Bổ sung: ADR 0008 (luồng đã đăng nhập giữ nguyên), ADR 0012

## Bối cảnh

Học viên cao học đi làm ban ngày, điện thoại gắn tài khoản Google công ty, và không phải ai cũng mang máy tính để
lấy mã kết nối. Giảng viên không nên có thêm việc. Khuôn mặt đã đủ để biết là ai, vậy không cần bắt đăng nhập
mỗi lần điểm danh.

## Quyết định

- Trang đầu (`/`) trên điện thoại có nút điểm danh cho mọi người, không cần đăng nhập.
- Thứ tự kiểm tra: vị trí trong trường, có lớp nào đang mở, quay đầu theo hướng ngẫu nhiên, rồi tìm khuôn mặt
  trong sinh viên của **các lớp đang mở**. Lớp và giờ suy ra từ lịch của người được nhận ra.
- Nhận khi độ giống từ `MATCH_THRESHOLD_HIGH` và hơn người giống nhì `MATCH_MARGIN` (0,1). Không đạt thì quét
  lại, không chuyển cho giảng viên. Số liệu: docs/evaluation mục 3.7.
- Người lạ, ảnh không rõ và sinh viên không có lớp lúc đó nhận **cùng một câu trả lời**, để không ai dùng trang này
  dò xem một người có học ở đây không.
- Không lưu ảnh hay vector của người không được nhận ra. Mỗi lượt bị từ chối chỉ ghi **thời điểm và lý do** vào
  `check_in_refusals`, xoá sau 90 ngày: đủ để đếm lỗi, không đủ để biết là ai (bổ sung 2026-12-24).
- Đăng ký khuôn mặt vẫn cần đăng nhập email trường một lần, ở bất kỳ máy nào: phải có một lần chứng minh khuôn
  mặt này thuộc MSSV nào.

## Phương án đã loại

- Đăng ký khuôn mặt bằng cách tự gõ MSSV: ai cũng nhận được MSSV của người khác, hoặc giảng viên phải kiểm tra từng
  người.
- Tìm trên toàn trường: người lạ lọt qua tăng gần tỉ lệ thuận với số người được tìm.

## Hệ quả

- Gian lận dễ hơn một chút: trước đây cần cả tài khoản lẫn khuôn mặt, nay chỉ cần một video quay đầu của người
  vắng. Vẫn còn các lớp: vị trí, hướng quay ngẫu nhiên, cờ dùng chung điện thoại, ảnh lớp.
- Hai người dùng chung một điện thoại vẫn bị gắn cờ, kể cả khi mượn máy thật lòng.
- Trang trả về tên người được nhận ra cho người đang cầm điện thoại. Đó là cách để sinh viên biết hệ thống nhận đúng.
