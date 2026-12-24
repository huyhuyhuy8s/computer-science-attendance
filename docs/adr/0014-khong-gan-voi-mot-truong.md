# ADR 0014: Không gắn với một trường

- Trạng thái: Chấp nhận (chủ dự án yêu cầu ngày 2026-12-24)
- Ngày: 2026-12-24
- Thay thế: các tên miền và địa chỉ cụ thể trong ADR 0007, 0008; câu "MSSV luôn lấy từ email" của ADR 0007

## Bối cảnh

Tên trường, logo, tên miền email và khuôn viên từng nằm trong mã nguồn. Ngoài ra hệ thống giả định email sinh viên
luôn là `MSSV@...` và giảng viên dùng tên miền khác sinh viên, điều không đúng ở nhiều trường.

## Quyết định

- Mỗi trường một bản cài đặt riêng, cấu hình bằng `.env`. Không làm nhiều trường chung một hệ thống: dữ liệu khuôn
  mặt của mỗi trường nằm riêng, và chưa ai cần.
- `STUDENT_EMAIL_DOMAIN`, `LECTURER_EMAIL_DOMAIN`, `CAMPUS_BOUNDS` bắt buộc, không có mặc định. Thiếu thì không khởi
  động, để không trường nào chạy nhầm bằng quy tắc của trường khác.
- `CAMPUS_BOUNDS` nhận nhiều cơ sở, cách nhau bằng dấu `;`.
- Danh sách lớp và form thêm tài khoản nhận thêm email sinh viên. Không có thì email là `MSSV@<tên miền>` như cũ. Email
  khác tên miền sinh viên trong danh sách bị bỏ qua vì không đăng nhập được.
- Hai tên miền giống nhau: không ai tự có tài khoản khi đăng nhập lần đầu, vì không phân biệt được sinh viên với
  giảng viên. Sinh viên có tài khoản khi được nhập vào lớp.
- Giao diện chỉ mang tên "Điểm danh" và biểu tượng riêng của sản phẩm.

## Hệ quả

- Ở trường có email không chứa MSSV, sinh viên đăng nhập trước khi có tên trong danh sách lớp sẽ mang mã lấy từ email.
  Nhập danh sách kèm email vẫn nhận ra đúng người, nhưng mã đó không tự đổi.
- Vẫn cần Google Workspace, tiếng Việt và giờ Việt Nam.
