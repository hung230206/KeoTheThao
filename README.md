# KèoThểThao Cần Thơ

Web ghép kèo thể thao cho Cần Thơ. Khách có thể tìm kèo và mở liên kết chia sẻ. Thành viên đăng nhập bằng số điện thoại để tạo kèo, xin tham gia, duyệt đội hình và nhận thông báo. Các địa điểm trong dữ liệu demo chỉ dùng để minh họa.

## Chạy local

Yêu cầu Node.js 24 LTS, npm 10+ và PostgreSQL 16+.

```bash
npm ci
npm run setup
npm run db:up
npm run api:migration:run
npm run db:seed
npm run dev
```

Mở [web local](http://localhost:3000). PostgreSQL trong Docker nghe tại `127.0.0.1:55432`. Nếu đã có PostgreSQL riêng, đặt `DATABASE_*` trong `apps/api/.env` và bỏ lệnh `db:up`. Migration dùng `gen_random_uuid()` tích hợp sẵn trong PostgreSQL. Các bản clone đã có tệp env cần đối chiếu cấu hình mẫu vì `npm run setup` giữ lại tệp có sẵn.

| Tài khoản demo                     | Số điện thoại | Mật khẩu mặc định |
| ---------------------------------- | ------------- | ----------------- |
| Minh Anh, chủ kèo và quản trị demo | `0900000001`  | `TeamKeo2026!`    |
| Hoàng Nam, người chơi              | `0900000002`  | `TeamKeo2026!`    |

Ở chế độ phát triển với `LOCAL_SMS_TEST=true`, dùng mã `123456` cho đăng ký và khôi phục mật khẩu. Chế độ production dùng SMS thực và cần cấu hình riêng. Seed chỉ dùng cho phát triển.

## Kiểm tra

```bash
npm run lint
npm test
npm run build
npm run test:e2e
```

E2E cần PostgreSQL và quyền tạo database để tạo, kiểm thử rồi dọn database tạm. Không chạy E2E song song với Nest watch vì cả hai ghi vào `dist`. CI có PostgreSQL 16 riêng và chạy trên pull request, `main` và nhánh `codex/*`.

Xem [API](docs/api.md), [kiến trúc](docs/architecture.md) và [triển khai, sao lưu](docs/operations.md).
