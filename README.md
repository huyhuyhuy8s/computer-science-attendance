# Attendance: điểm danh lớp học bằng khuôn mặt

Sinh viên tự điểm danh trên điện thoại khi đang ở trường; giảng viên theo dõi, duyệt các trường hợp đáng ngờ và sửa
kết quả. Fork của [duyhungg/computer-science-attendance](https://github.com/duyhungg/computer-science-attendance).

Quy tắc dự án: [CLAUDE.md](CLAUDE.md). Thuật ngữ: [GLOSSARY.md](GLOSSARY.md). Quyết định: [docs/adr](docs/adr).

## Luồng chính

1. Giảng viên tạo lớp từ file Excel danh sách lớp và nhập lịch học.
2. Sinh viên đăng nhập bằng email trường, đồng ý và quét khuôn mặt một lần.
3. Buổi học tự mở điểm danh 30 phút trước giờ. Sinh viên điểm danh trên điện thoại khi ở trường.
4. Giảng viên xem số liệu trực tiếp, duyệt các trường hợp đáng ngờ, đơn nghỉ và khiếu nại, và sửa kết quả khi cần.

## Thành phần

| Thư mục | Nội dung |
| --- | --- |
| `apps/web` | Next.js: giao diện, đăng nhập, nghiệp vụ, database |
| `services/ai` | Python: tìm khuôn mặt và tính embedding (InsightFace), HTTP nội bộ |
| `infra` | Deploy lên máy chủ, backup |
| `eval` | Đo độ chính xác, độ bền, tốc độ. Kết quả: [docs/evaluation](docs/evaluation/README.md), trang `/evaluation` |

## Cài đặt cho một trường

Mỗi trường một bản riêng (ADR 0014). Máy chủ cần Docker có Compose, Tailscale, và SSH vào được.

```bash
bash infra/deploy.sh <ssh host>
```

Lần đầu, script tạo `.env` với secret ngẫu nhiên rồi dừng để bạn điền thông tin của trường. Điền xong thì chạy lại.

| Biến | Ý nghĩa |
| --- | --- |
| `STUDENT_EMAIL_DOMAIN` | Tên miền email sinh viên |
| `LECTURER_EMAIL_DOMAIN` | Tên miền email giảng viên, có thể trùng với sinh viên |
| `CAMPUS_BOUNDS` | Khuôn viên: nam,tây,bắc,đông; nhiều cơ sở cách nhau bằng `;` |

Danh sách lớp là file Excel có cột “Mã SV” và “Họ và tên”. Nếu email của trường không phải `MSSV@tên-miền`, thêm cột
“Email”.

Script build, chạy và mở địa chỉ HTTPS bằng Tailscale
Funnel. Chạy lại lúc nào cũng được: `.env` và dữ liệu trên máy chủ được giữ nguyên. Chỉ Funnel mở ra ngoài; các cổng
của ứng dụng chỉ nghe trên localhost.

### Bật đăng nhập Google

1. [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials) → *Create credentials* →
   *OAuth client ID* → *Web application*.
2. *Authorized redirect URI*: `<APP_URL>/api/auth/callback/google` (`APP_URL` nằm trong `.env` trên máy chủ).
3. Điền `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` và `ADMIN_EMAIL` vào `.env` trên máy chủ, rồi chạy lại script.

`ADMIN_EMAIL` nên là Gmail cá nhân: email sinh viên phải để dành cho tài khoản sinh viên của bạn.
Trang đầu chỉ cho chọn tài khoản tổ chức, nên admin dùng Gmail cá nhân đăng nhập ở `/?admin`.

## Chạy dev

Cần Node 22.18+ và PostgreSQL 16 có pgvector.

```bash
cd apps/web && npm install
export DATABASE_URL=postgresql://postgres:postgres@localhost:5432/attendance
export APP_URL=http://localhost:3000 AUTH_SECRET=$(openssl rand -hex 32)
export STUDENT_EMAIL_DOMAIN=student.example.edu LECTURER_EMAIL_DOMAIN=example.edu
export CAMPUS_BOUNDS=8,102,23.5,110   # cả Việt Nam, để điểm danh được khi dev
npm run dev
```

## Kiểm thử

```bash
cd apps/web
npm run check     # format, lint, type check (Vite+)
npm test          # cần database trống; đặt TEST_DATABASE_URL nếu khác postgres:postgres@localhost/attendance_test
cd ../../services/ai && pip install -e ".[dev]" && pytest
```

## Lưu ý

- Trọng số InsightFace `buffalo_l` chỉ dùng cho mục đích phi thương mại.
- Backup, khôi phục và đổi secret: [docs/backup.md](docs/backup.md).
