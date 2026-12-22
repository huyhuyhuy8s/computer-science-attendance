# ADR 0010: Next.js làm backend, Python chỉ nhận diện khuôn mặt

- Trạng thái: Chấp nhận (chủ dự án chọn ngày 2026-12-22)
- Ngày: 2026-12-22
- Thay đổi: tech stack ở CLAUDE.md §3

## Bối cảnh

Bản fork này do một người làm TypeScript bảo trì. Backend FastAPI cũ (khoảng 5.700 dòng, 65 endpoint) chạy tốt
nhưng khó sửa với người không quen Python. Riêng nhận diện khuôn mặt cần Python vì InsightFace là thư viện Python.

## Quyết định

- **Next.js** giữ giao diện, đăng nhập, nghiệp vụ và database (Drizzle, Better Auth).
- **Dịch vụ khuôn mặt** (`services/ai`) nhận một ảnh, trả về các khuôn mặt và embedding. Không database, không
  lưu gì, chỉ mở trong mạng Docker nội bộ.
- Bỏ Redis và worker: một ảnh selfie đủ nhanh để xử lý ngay trong request.
- Giao diện dùng `@cone-labs/design` với màu cyan thay cho hồng, mặc định nền sáng. Không dùng xanh chanh vì dễ
  nhầm với màu xanh của "Có mặt".
- Vite+ thay cho ESLint và Vitest cài riêng. Next.js vẫn tự build.

## Phương án đã loại

- Giữ FastAPI và chỉ sửa giao diện: ít việc hơn, nhưng chủ dự án không bảo trì được phần nghiệp vụ.
- Chạy hai backend trên cùng database: khó hiểu và khó bảo trì hơn từng cái riêng.

## Hệ quả

- Database mới, không chuyển dữ liệu từ bản cũ.
- Nhập Excel, lịch học, điểm danh, khiếu nại và báo cáo đã được viết lại; mã FastAPI đã xóa, còn trong lịch sử Git và
  repo gốc.
- Ghép khuôn mặt trong ảnh lớp dùng cách tham lam (điểm cao trước) thay cho Hungarian: ảnh lớp giờ chỉ để gắn cờ.
- Bỏ khỏi phiên bản đầu: đối chiếu mặt lạ khi đăng ký muộn (ADR 0002) và phát hiện về sớm.
