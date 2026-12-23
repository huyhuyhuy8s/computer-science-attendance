# ADR 0012: Kết nối điện thoại bằng mã dùng một lần

- Trạng thái: Chấp nhận
- Ngày: 2026-12-23
- Bổ sung: ADR 0007 (danh tính vẫn chỉ đến từ tài khoản trường)

## Bối cảnh

Nhiều học viên cao học đi làm ban ngày, điện thoại đã có tài khoản Google do công ty quản lý. Android chỉ cho
một tài khoản loại này trên mỗi máy, nên muốn đăng nhập email trường trên điện thoại thì phải gỡ tài khoản công
ty. Phiên đăng nhập cũ lại chỉ dài 7 ngày, tức là gần như tuần nào cũng phải làm lại.

## Quyết định

- Sinh viên đăng nhập Google của trường ở bất kỳ trình duyệt nào (thường là máy tính), lấy mã 8 ký tự rồi nhập
  trên điện thoại ở trang đầu. Điện thoại có phiên riêng, không cần tài khoản Google nào.
- Máy tính hiện mã QR chứa đường dẫn kèm mã; quét xong vẫn phải bấm “Đăng nhập trên máy này”. Mã nằm sau dấu `#` nên không vào log
  máy chủ. Nhập tay vẫn được. Vẽ QR bằng `uqr` (MIT, không kéo theo thư viện nào).
- Mã dùng một lần, hết hạn sau 10 phút, chỉ lưu dạng băm. Mỗi lần kết nối ghi `audit_logs`.
- Phiên của sinh viên dài 180 ngày (một học kỳ). Giảng viên và admin vẫn phải đăng nhập lại sau 7 ngày, vì họ
  xem được dữ liệu của cả lớp. Khoá tài khoản vẫn kết thúc mọi phiên ngay.

## Phương án đã loại

- Liên kết Gmail cá nhân: thêm một danh tính phải quản lý, và trái ADR 0007.
- Gửi mã qua email trường: cần thêm dịch vụ gửi thư, và điện thoại thường cũng không có hộp thư trường.
- Passkey: điện thoại vẫn phải đăng nhập được một lần trước đã.

## Hệ quả

- Đưa mã cho người khác không giúp điểm danh hộ: vẫn phải qua kiểm tra khuôn mặt, vị trí và quay đầu. Người cầm
  mã xem được lịch sử điểm danh của chủ mã.
- Sinh viên mất email trường vẫn dùng được phiên đang có cho đến khi hết hạn hoặc bị khoá tài khoản.
