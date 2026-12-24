# ADR 0007: Chỉ đăng nhập bằng tài khoản trường

- Trạng thái: Chấp nhận (chủ dự án chọn ngày 2026-12-22)
- Tên miền và địa chỉ cụ thể bên dưới: nay là cấu hình, xem ADR 0014
- Ngày: 2026-12-22
- Thay thế: phần "Tự đăng ký" của ADR 0005 (phần "Xin tham gia lớp" giữ nguyên); phần Gmail cá nhân của ADR 0006

## Bối cảnh

ADR 0005 cho mọi Gmail tự đăng ký bằng một MSSV chưa có chủ. Khi sinh viên tự điểm danh trên điện thoại
(ADR 0008), tài khoản là danh tính được ghi nhận, nên không thể để ai cũng nhận MSSV của người khác.

## Quyết định

- Sinh viên chỉ đăng nhập bằng `MSSV@student.hcmute.edu.vn`. MSSV luôn lấy từ email, không ai tự gõ. Lần đầu
  đăng nhập thì tạo tài khoản; chưa có trong danh sách lớp thì xin tham gia, giảng viên duyệt.
- Giảng viên chỉ đăng nhập bằng email `@hcmute.edu.vn` và phải được admin thêm trước.
- Admin được dùng tài khoản Google bất kỳ, vì chỉ được tạo bằng tay. Nút đăng nhập gửi `hd=*` để Google ẩn
  Gmail cá nhân; admin vào `/?admin` để thấy mọi tài khoản. `hd` chỉ là gợi ý, máy chủ vẫn kiểm tra như trên.
- Token Google phải có claim `hd` thuộc một trong hai tên miền trên. Tài khoản Google cá nhân có thể mang địa
  chỉ giống email trường nhưng không có `hd`.
- Kiểm tra ở **mọi** lần đăng nhập, kể cả tài khoản đã liên kết `google_sub`.

## Hệ quả

- Một email chỉ có một vai trò: admin dùng email sinh viên của mình thì không thể đồng thời là sinh viên trong
  lớp. Nhập danh sách lớp có MSSV đó sẽ báo lỗi rõ ràng. Admin nên dùng Gmail cá nhân.
- Sinh viên mất quyền dùng email trường thì không đăng nhập được nữa (phiên đang có: xem ADR 0012).
