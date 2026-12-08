# KèoThểThao Cần Thơ

Web ghép kèo bóng đá tại Cần Thơ. Khách có thể tìm kèo và xem hồ sơ cầu thủ công khai. Thành viên đăng nhập bằng số điện thoại và mật khẩu để tạo kèo, xin tham gia, duyệt đội hình và nhận thông báo.

## Chạy local

Yêu cầu Node.js 24 LTS, npm 10+ và PostgreSQL 16+.

```bash
npm ci
npm run setup
npm run db:up
npm run api:migration:run
npm run dev
```

Mở [web local](http://localhost:3000). PostgreSQL trong Docker nghe tại `127.0.0.1:55432`. Nếu đã có PostgreSQL riêng, đặt `DATABASE_*` trong `apps/api/.env` và bỏ lệnh `db:up`. Migration dùng `gen_random_uuid()` tích hợp sẵn trong PostgreSQL. Các bản clone đã có tệp env cần đối chiếu cấu hình mẫu vì `npm run setup` giữ lại tệp có sẵn.

Điền `TWILIO_VERIFY_SERVICE`, `TWILIO_API_KEY` và `TWILIO_API_SECRET` trong `apps/api/.env` để gửi và xác minh SMS đăng ký, khôi phục mật khẩu. Tạo Twilio Verify Service dùng OTP 6 chữ số và bật gửi SMS đến số Việt Nam. Khi thiếu thông tin Twilio, ứng dụng báo lỗi ở bước gửi mã hoặc xác minh. Cơ sở dữ liệu mới bắt đầu trống. Nếu đã từng chạy seed ở máy, dùng một cơ sở dữ liệu mới để xem ứng dụng với dữ liệu trống.

## Kiểm tra

```bash
npm run lint
npm test
npm run build
npm run test:e2e
```

E2E cần PostgreSQL và quyền tạo database để tạo, kiểm thử rồi dọn database tạm. Không chạy E2E song song với Nest watch vì cả hai ghi vào `dist`. CI có PostgreSQL 16 riêng và chạy trên pull request, `main` và nhánh `codex/*`.

Xem [API](docs/api.md), [kiến trúc](docs/architecture.md) và [triển khai, sao lưu](docs/operations.md).
