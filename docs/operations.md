# Triển khai và vận hành KèoThểThao Cần Thơ

## Môi trường

1. Cấp PostgreSQL 16+, tạo database và tài khoản migration. Sao lưu dữ liệu có sẵn trước khi chạy migration. Chạy `npm ci`, `npm run build` và `npm run api:migration:run` từ bản phát hành đã kiểm thử.
2. Chạy API với `NODE_ENV=production`, `JWT_SECRET` ngẫu nhiên ít nhất 32 ký tự, `WEB_ORIGIN` là origin HTTPS chính xác của web. Đặt `API_HOST` theo mạng nội bộ triển khai. Next chạy cùng origin với trình duyệt và chuyển tiếp `/api` qua `API_INTERNAL_URL`; đặt biến này trước lúc build. Chỉ điền `TRUST_PROXY` bằng địa chỉ proxy đã xác nhận có lọc header chuyển tiếp. Chạy API và web bằng tài khoản dịch vụ riêng, có giám sát tiến trình.
3. Tạo Twilio Verify Service dùng OTP 6 chữ số và cấu hình kênh SMS cho số Việt Nam. Cấp secret ở môi trường deploy qua `TWILIO_VERIFY_SERVICE`, `TWILIO_API_KEY`, `TWILIO_API_SECRET`. Thử nhận SMS đăng ký và khôi phục với số điện thoại thử đã được cho phép trước khi mở truy cập. Không dùng tài khoản seed hoặc mã local trên môi trường này.
4. Cấp quyền quản trị trực tiếp trong database cho tài khoản đã xác minh mà nhóm vận hành kiểm soát. Chạy câu lệnh tham số hóa `UPDATE users SET moderator = true WHERE "phoneNumber" = $1` với số chuẩn `+84…` đã đối chiếu. Người chơi gửi báo cáo trong chi tiết kèo, quản trị xử lý trong Hồ sơ cá nhân. Hành động xử lý lưu người thực hiện và thời điểm.
5. Theo dõi `/api/health` cho tiến trình, `/api/ready` cho khả năng kết nối database và schema. Cảnh báo lỗi 5xx, tỷ lệ lỗi gửi SMS và sự cố backup qua hệ thống giám sát của môi trường triển khai. Thông báo về kèo xuất hiện trong Hồ sơ cá nhân khi người chơi mở ứng dụng.

## Dữ liệu cũ

Migration giữ nguyên ID, hồ sơ, email cũ, trận và đội hình. Chỉ trận có thành phố Cần Thơ được phục vụ ở bản này; địa chỉ ngoài Cần Thơ không được đổi nhãn tự động. Tài khoản cũ chỉ có email cần được nhóm xác minh chủ tài khoản trước khi gán số điện thoại bằng quy trình vận hành riêng. Không suy ra số từ email. Sau khi xác minh, cập nhật số chuẩn `+84…` duy nhất và hướng dẫn chủ tài khoản dùng OTP đặt lại mật khẩu.

Khi đã phát sinh tài khoản mới bằng số điện thoại, quay về bản email cần kế hoạch dữ liệu và backup trước phát hành. Migration quay lui từ chối hạ schema email nếu có tài khoản chưa có email. Giữ bản sao trước migration và ưu tiên sửa tiến, tránh làm mất dữ liệu phát sinh sau phát hành.

## Sao lưu và phục hồi

Ví dụ dùng biến kết nối PostgreSQL do môi trường quản lý. Trên production, lưu bản dump đã mã hóa ngoài máy chủ ứng dụng và dùng lịch backup của hạ tầng.

```bash
pg_dump --format=custom --file=keo.dump
pg_restore --list keo.dump
createdb keo_restore_check
pg_restore --exit-on-error --no-owner --dbname=keo_restore_check keo.dump
```

Diễn tập phục hồi vào database riêng và kiểm tra đăng nhập, tìm kèo, đội hình và thông báo. Xác nhận lại các bản ghi quan trọng trước khi chuyển ứng dụng sang database phục hồi. Reset khóa phiên hoặc dọn các phiên cũ nếu phải phục hồi bản backup về thời điểm trước sự cố tài khoản.

Tài liệu nhà cung cấp: [Twilio Verify API](https://www.twilio.com/docs/verify/api).
