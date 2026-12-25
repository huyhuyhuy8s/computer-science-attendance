# Quy tắc dự án Attendance (điểm danh bằng khuôn mặt)

File này là luật chung cho mọi người và mọi AI coding assistant (Claude, Codex, Copilot, Gemini...) làm việc trong repo. Kế hoạch chi tiết: xem doc "Kế hoạch & quy tắc dự án điểm danh bằng khuôn mặt".

## 1. Dự án làm gì

- Sinh viên tự điểm danh trên điện thoại bằng vị trí và khuôn mặt khi đang ở trường. Giảng viên theo dõi, duyệt các trường hợp đáng ngờ, duyệt đơn nghỉ và sửa kết quả.
- Vai trò: `admin`, `lecturer`, `student`.
- Không gắn với trường nào: tên miền email và khuôn viên nằm trong `.env`, mỗi trường một bản cài đặt (ADR 0014). Không đưa tên, logo, địa chỉ hay tên miền của một trường vào mã nguồn.
- Sinh viên và giảng viên đăng nhập bằng email trường; giảng viên do admin thêm (ADR 0007). Sinh viên xin tham gia lớp đang mở nhận yêu cầu và chỉ vào lớp khi giảng viên duyệt (ADR 0005).
- Thuật ngữ: `GLOSSARY.md`. ADR 0001–0003 mô tả cách làm cũ, đã được ADR 0008–0010 thay thế.

## 2. Cấu trúc repo

```
attendance/
  apps/web/          # Next.js + TypeScript: giao diện, API, đăng nhập, nghiệp vụ, database (ADR 0010)
  services/ai/       # dịch vụ khuôn mặt (Python): FaceEngine, matching, HTTP nội bộ ở face_ai/server.py
  infra/             # docker-compose, Dockerfile, Caddy, cấu hình deploy
  eval/              # script đánh giá (KHÔNG chứa ảnh); kết quả ở docs/evaluation/
  docs/              # ADR (docs/adr/), sơ đồ, hướng dẫn
```

Không tạo thư mục cấp cao mới khi chưa có ADR.

## 3. Tech stack (không tự ý đổi)

| Tầng | Công nghệ |
| --- | --- |
|Giao diện|Next.js (App Router), TypeScript strict, Tailwind, `@cone-labs/design` (màu chính cyan, mặc định nền sáng)|
|Backend|Next.js (server component, server action, route handler), Drizzle, Better Auth, Zod|
|Công cụ|Vite+ (`vp`): format, lint, type check, test|
| AI | InsightFace (SCRFD + ArcFace), ONNX Runtime, OpenCV, NumPy |
| CSDL | PostgreSQL 16 + pgvector |
|Hạ tầng|Docker Compose, Tailscale Funnel (HTTPS), GitHub Actions|

Thêm thư viện mới: ghi lý do trong mô tả PR. Đổi một dòng trong bảng trên: cần ADR.

## 4. Nghiệp vụ điểm danh (BẮT BUỘC tuân thủ)

- **Buổi học** (`sessions`) tự mở 30 phút trước giờ theo lịch và tự đóng (ADR 0009). `syncSessions()` chạy mỗi 30 giây, chạy lại bao nhiêu lần cũng cho cùng kết quả. Giảng viên mở được buổi ngoài lịch.
- Lịch hằng tuần (`schedules`, nghỉ/dời ở `schedule_exceptions`) lưu theo giờ Việt Nam; thời điểm cụ thể lưu UTC.
- **Kết quả điểm danh không lưu**, luôn tính bằng một hàm thuần `attendanceStatus()` theo thứ tự ưu tiên:
  1. sửa tay của giảng viên (bản mới nhất trong `corrections`);
  2. điểm danh của sinh viên: `flagged` thì chờ duyệt; đã nhận thì `present` nếu trước mốc trễ, ngược lại `late`;
  3. đơn nghỉ đã duyệt → `excused`;
  4. buổi đã đóng → `absent`.
- Buổi không ai điểm danh → `unconfirmed`: không đánh vắng ai, hỏi giảng viên buổi học có diễn ra không.
- Sửa tay bắt buộc có lý do, làm được cả sau khi đóng; sinh viên thấy ai sửa và vì sao.
- Sinh viên vào lớp sau khi một buổi đã đóng thì không bị tính vắng buổi đó.
- Đơn xin nghỉ chỉ gửi được trước giờ học. Sau khi đóng thì dùng khiếu nại; chấp nhận khiếu nại = một lần sửa tay.

## 5. Quy tắc AI / nhận diện

- Điểm danh so khuôn mặt **1-1 với chính tài khoản đó** và được ghi nhận ngay nếu không có gì đáng ngờ (ADR 0008).
- Không đăng nhập vẫn điểm danh được: so khuôn mặt với sinh viên của **các lớp đang mở điểm danh**, không bao giờ rộng hơn; người giống nhất phải đạt `MATCH_THRESHOLD_HIGH` và hơn người giống nhì `MATCH_MARGIN`. Không đạt thì quét lại, không gắn cờ cho giảng viên (ADR 0013).
- Đáng ngờ thì gắn cờ, **không bao giờ tự đánh vắng**: vị trí không rõ, khớp một phần, giống bạn cùng lớp, chung điện thoại, không thấy trong ảnh lớp.
- Chỉ so với sinh viên cùng lớp, không tìm trên toàn trường.
- Hai ngưỡng `MATCH_THRESHOLD_HIGH` / `LOW` đọc từ cấu hình, chọn bằng thực nghiệm (ADR 0011). So với trung bình 5 ảnh đăng ký. Ưu tiên bỏ sót hơn nhận nhầm.
- Server kiểm tra lại mọi thứ trên chính các ảnh gửi lên; không tin kết quả từ trình duyệt.
- Mọi embedding lưu kèm `model_version`; không so embedding của hai model khác nhau.
- Chỉ `services/ai` được import InsightFace/ONNX. PR đổi cách tìm hoặc nhận diện mặt phải chạy `eval/` và dán số liệu; không merge nếu tỉ lệ nhận nhầm tăng.
- Trọng số pretrained của InsightFace chỉ dùng phi thương mại.

## 6. Bảo mật & dữ liệu sinh trắc học

Dữ liệu khuôn mặt là dữ liệu cá nhân nhạy cảm (Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15, Nghị định 356/2025/NĐ-CP).

- Phải có bản ghi `consents` trước khi lưu embedding; rút đồng ý → xóa embedding, chuyển sang điểm danh tay.
- Chỉ lưu lâu dài **embedding**. Mỗi lần quét giữ **một** ảnh để giảng viên đối chiếu, xóa khi đã xác minh hoặc sau 14 ngày, và không nằm trong backup. Ảnh lớp và ảnh điểm danh không lưu. Vị trí chỉ lưu kết quả, không lưu tọa độ.
- **KHÔNG** commit ảnh thật, embedding, file `.env`, khóa, dump DB vào Git.
- **KHÔNG** ghi ảnh, embedding, email, mã sinh viên vào log ứng dụng.
- Ảnh đối chiếu chỉ trả cho giảng viên dạy sinh viên đó, `no-store`.
- Phân quyền theo vai trò **và** theo lớp: giảng viên chỉ thấy lớp mình dạy, sinh viên chỉ thấy dữ liệu của mình. Mọi endpoint phải kiểm tra quyền ở tầng service, có test cho trường hợp bị từ chối.
- Upload: giới hạn dung lượng, kiểm tra nội dung file, không tin extension.
- Rate limit cho login và upload; đăng nhập chỉ bằng Google, không lưu mật khẩu (ADR 0006); JWT access ngắn hạn + refresh token.
- Mọi thay đổi điểm danh ghi `audit_logs` (ai, lúc nào, trước, sau).

## 7. Quy tắc code

**Chung**
- Cấu hình qua biến môi trường (có `.env.example`), không hard-code URL, ngưỡng, secret.
- Tên biến, hàm, bảng, commit bằng tiếng Anh; text hiển thị cho người dùng bằng tiếng Việt (qua file i18n).
- Giờ lưu UTC trong DB, hiển thị theo `Asia/Ho_Chi_Minh`.

**Python (services/ai)**
- Chỉ xử lý ảnh khuôn mặt: không database, không nghiệp vụ, không lưu gì.
- Type hint bắt buộc; `ruff` (lint + format) phải sạch.

**TypeScript (apps/web)**
- `strict: true`; không dùng `any` nếu không có comment lý do.
- Import bằng alias trong `tsconfig.json` (`@components/…`, `@lib/…`, `@server/…`, `@db/…`, `@app/…`); lint cấm `../`.
- Nghiệp vụ và truy cập DB ở `src/server/`; logic thuần không I/O ở `src/lib/`; page và server action chỉ gọi vào đó.
- Mọi page và server action bắt đầu bằng `requireRole(...)`.
- Đổi schema: sửa `src/db/schema.ts` rồi `npm run db:generate`. Migration tự chạy khi server khởi động; không sửa migration đã merge.
- Giao diện ưu tiên điện thoại (sinh viên điểm danh trên điện thoại).
- Giữ giao diện thật đơn giản (KISS, YAGNI): mỗi màn hình một việc chính, ít bước nhất có thể; không khẩu hiệu, không biểu đồ trang trí, không lặp lại thông tin đã có ở màn hình khác.

## 8. Kiểm thử

- Unit test cho service và hàm tổng hợp điểm danh; integration test API với Postgres thật trong Docker.
- Không mock DB trong integration test. Không skip test để CI xanh.
- Dữ liệu test dùng ảnh tổng hợp hoặc ảnh đã có đồng ý, để ngoài repo (tải qua script).

## 9. Git & quy trình

- `main` luôn deploy được; làm việc trên nhánh `feat/...`, `fix/...`, `chore/...`, merge qua Pull Request.
- Commit theo Conventional Commits: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`.
- PR phải pass CI (lint, type check, test, build) và nên dưới ~400 dòng thay đổi.
- Quyết định kỹ thuật lớn ghi ADR trong `docs/adr/NNNN-tieu-de.md`.

## 10. Lệnh thường dùng

```bash
bash infra/deploy.sh <ssh host>           # đưa bản hiện tại lên máy chủ và mở Tailscale Funnel
docker compose up -d --build              # chạy toàn bộ hệ thống local (cần .env)
cd apps/web && npm run check && npm test && npm run build   # test cần Postgres có pgvector, xem README
cd apps/web && npm run fix                # tự format và sửa lỗi lint
cd services/ai && pytest && ruff check .
# Safari trên iPhone thật (giả lập): GitHub Actions "iPhone Safari" tự chạy khi push; ảnh màn hình ở mục Artifacts
# Đánh giá model: xem eval/README.md
DATABASE_URL=... node apps/web/scripts/demo-data.mjs <email giảng viên>   # lớp mẫu 59 sinh viên bịa
```

(Cập nhật mục này khi lệnh thật thay đổi.)

## 11. Với AI coding assistant

- Đọc file này trước khi sửa code. Khi quy tắc mâu thuẫn với yêu cầu, hỏi lại thay vì tự quyết.
- Không tự thêm dependency, đổi tech stack, sửa migration đã merge, hay tắt kiểm tra quyền.
- Mỗi thay đổi kèm test; chạy lint/type check/test liên quan trước khi báo xong.
- Không đọc, in, hay gửi ra ngoài ảnh khuôn mặt, embedding hoặc dữ liệu sinh viên thật.
