# REST API MVP

Base URL: `http://localhost:3001/api`. Trình duyệt gọi `/api` cùng origin của Next.js; rewrite chuyển tiếp đến NestJS để cookie dùng cùng origin.

Các request ghi dữ liệu cần `Content-Type: application/json` và `X-KT-Client: web`. API kiểm tra Origin (khi có), chỉ cho phép `WEB_ORIGIN`; JWT cookie có HttpOnly, SameSite=Lax, Secure khi production, hết hạn 1 ngày. CLI có thể dùng Bearer JWT thay cookie. Không lưu JWT vào localStorage.

| Method | Endpoint                           | Quyền         | Kết quả                                                                               |
| ------ | ---------------------------------- | ------------- | ------------------------------------------------------------------------------------- |
| GET    | `/health`                          | Công khai     | Kiểm tra tiến trình API; không phải readiness database                                |
| POST   | `/auth/register`                   | Công khai     | `{name,phoneNumber,password,code}` và thông tin hồ sơ tùy chọn → hồ sơ riêng + cookie |
| POST   | `/auth/code`                       | Công khai     | `{phoneNumber}` → yêu cầu gửi OTP                                                     |
| POST   | `/auth/reset`                      | Công khai     | `{phoneNumber,password,code}` → đặt lại mật khẩu, thu hồi phiên                       |
| POST   | `/auth/login`                      | Công khai     | `{phoneNumber,password}` → hồ sơ riêng + session cookie                               |
| POST   | `/auth/logout`                     | Công khai     | Thu hồi phiên hiện tại và xóa cookie                                                  |
| GET    | `/auth/me`                         | Đăng nhập     | Hồ sơ riêng                                                                           |
| PATCH  | `/auth/me`                         | Đăng nhập     | Họ tên và các trường hồ sơ cần cập nhật → hồ sơ đã lưu                                |
| GET    | `/users/:id`                       | Công khai     | Hồ sơ công khai                                                                       |
| GET    | `/matches`                         | Công khai     | `{items,total,page,limit}`                                                            |
| GET    | `/matches/mine`                    | Đăng nhập     | `{hosted,requests,opponents}`                                                         |
| GET    | `/matches/:id`                     | Công khai     | Chi tiết, host công khai, đội hình đã duyệt, quota vị trí                             |
| POST   | `/matches`                         | Đăng nhập     | Tạo kèo (có `matchType`, `recruitmentCount`, `contactPhone`)                          |
| PATCH  | `/matches/:id`                     | Chủ kèo       | Sửa thông tin (gồm `contactPhone`) trước giờ bắt đầu                                  |
| PATCH  | `/matches/:id/status`              | Chủ kèo       | `{status:"cancelled"\|"completed"}`                                                   |
| POST   | `/matches/:id/requests`            | Đăng nhập     | `{contactPhone,positionId?,message?}` → yêu cầu pending                               |
| GET    | `/matches/:id/requests/me`         | Người yêu cầu | Xem yêu cầu của chính mình (gồm `contactPhone` đã gửi)                                |
| DELETE | `/matches/:id/requests/me`         | Người yêu cầu | Rút ngay yêu cầu pending hoặc rời trận đã duyệt trước giờ đá                          |
| GET    | `/matches/:id/requests`            | Chủ kèo       | Danh sách yêu cầu, người gửi, `contactPhone`, lời nhắn, vị trí                        |
| PATCH  | `/matches/:id/requests/:requestId` | Chủ kèo       | `{status:"accepted"\|"rejected"}`                                                     |

GET `/matches` nhận: `matchType` (`teammate|opponent`, mặc định `teammate`), `sport=football`, `pitchSize` (`5|7`), `district`, `level`, `q`, `from`, `to` (ISO8601 bắt buộc có múi giờ; `from` inclusive `>=`, `to` exclusive `<`), `available=true`, `sort=soonest|newest|fee`, `page` (1..10000), `limit` (1..30, mặc định 12). Danh sách trả các kèo bóng đá ở Cần Thơ còn mở và chưa bắt đầu. `q` tìm tên kèo, tên sân, địa chỉ hoặc quận bằng ILIKE; `district` lọc khu vực bằng ILIKE; ký tự wildcard được escape. Trình độ là bộ lọc chính xác; bỏ bộ lọc để bao gồm mọi trình độ.

`GET /matches/mine` trả kèo đã tổ chức trong `hosted` (kèm `pendingCount`), yêu cầu đã gửi trong `requests` và các kèo đối thủ do mình tổ chức đã chọn được đội trong `opponents`. Kèo bị kiểm duyệt ẩn được loại khỏi cả ba danh sách. Thông báo kiểm duyệt vẫn xuất hiện trong hộp thông báo của tài khoản liên quan.

POST `/matches` ví dụ (Tìm đồng đội bóng đá):

```json
{
  "matchType": "teammate",
  "sport": "football",
  "title": "Tuyển 3 bạn đá sân 5 Ninh Kiều",
  "pitchSize": 5,
  "level": "all",
  "district": "Ninh Kiều",
  "venue": "Sân thể thao Cần Thơ",
  "address": "12 Nguyễn Văn A, Phường 1",
  "startsAt": "2030-01-20T19:00:00+07:00",
  "durationMinutes": 90,
  "recruitmentCount": 3,
  "contactPhone": "0912345678",
  "description": "Đến sớm 10 phút để khởi động.",
  "positions": [{ "name": "Thủ môn", "quantity": 1 }]
}
```

PATCH `/matches/:id` nhận các trường trên trừ `matchType`, `sport`, `recruitmentCount`/`capacity`, `positions` (phải bỏ các trường đó). `contactPhone` bắt buộc khi tạo kèo/gửi yêu cầu mới (chuẩn hóa về `+84...`) và được hỗ trợ cập nhật khi sửa kèo mà không đổi số tài khoản host. `recruitmentCount` (1..99) quy đổi thành `capacity = recruitmentCount + 1`; vẫn hỗ trợ client cũ gửi `capacity` (2..100) nhưng từ chối 400 nếu cả hai mâu thuẫn. `fee` là tùy chọn (mặc định `0`). Kèo bóng đá mới cần `pitchSize` bằng `5` hoặc `7`. Kèo cũ có thể chưa có loại sân. Tạo kèo mặc định dùng loại `teammate`. `startsAt` luôn cần ở tương lai và bắt buộc có múi giờ (`Z` hoặc `±HH:MM`). Thời lượng 30..360 phút; phí nguyên 0..10.000.000 VNĐ. ID dùng UUID. Không nhận các trường ngoài DTO.

Mã lỗi: 400 dữ liệu không hợp lệ hoặc gọi endpoint xin tham gia cá nhân cho kèo `opponent`; 401 chưa đăng nhập; 403 thiếu quyền/Origin/header; 404 không tìm thấy; 409 yêu cầu trùng, hết chỗ, quota đầy hoặc trạng thái không cho phép; 429 vượt 30 lần đăng ký/đăng nhập trong 1 phút/IP/tiến trình.

Hồ sơ công khai trả về đúng các trường `id`, `name`, `avatarUrl`, `age`, `gender`, `level` và `preferredPositions`. `avatarUrl` nhận URL HTTP(S), `age` nhận số nguyên từ 1 đến 120, `gender` nhận `male`, `female` hoặc `other`. Ba trường này có thể là `null`. `level` mặc định `all`. `preferredPositions` là mảng không trùng lặp, nhận `GK`, `DF`, `MF`, `FW` theo thứ tự thủ môn, hậu vệ, tiền vệ, tiền đạo. Đăng ký nhận các trường này dưới dạng tùy chọn. `PATCH /auth/me` áp dụng thay đổi cho chính tài khoản đăng nhập. Các trường hồ sơ tùy chọn có thể được giữ nguyên bằng cách bỏ qua trong request.

Số điện thoại tài khoản nằm trong hồ sơ riêng. Đường dẫn `/matches/:id/contact` trả số liên hệ kèo cho thành viên đăng nhập. Chủ kèo và chính người gửi đọc số liên hệ của yêu cầu qua các đường dẫn có quyền tương ứng.

Mã xác thực đăng ký và khôi phục mật khẩu do Twilio Verify gửi và kiểm tra. API trả 503 khi thiếu cấu hình, nhà cung cấp lỗi hoặc mất kết nối. API trả 400 cho mã sai hoặc hết hạn.

API tự gán Cần Thơ cho kèo mới. Các request tìm, tạo, sửa kèo và sửa hồ sơ giữ hợp đồng dữ liệu không có trường thành phố đầu vào.

- `GET /notifications`, `PATCH /notifications/:id/read` đọc hộp thông báo và đánh dấu đã đọc cho chính tài khoản.
- Luồng Tìm đồng đội giới hạn mỗi tài khoản tối đa 3 yêu cầu đồng đội đang chờ bằng PostgreSQL advisory lock theo tài khoản. Luồng Tìm đối thủ hiện xử lý yêu cầu độc lập và chưa có giới hạn số yêu cầu chờ theo tài khoản.
- Người gửi có thể **rút ngay** yêu cầu đang chờ bất kỳ lúc nào (kể cả sau giờ bắt đầu nếu vẫn `pending`). Yêu cầu đã rút hoặc bị từ chối vẫn hiện trong `GET /matches/mine` khi kèo còn hiển thị.
- `GET /matches/:id/contact` trả số điện thoại liên hệ của kèo (fallback về số tài khoản host đối với kèo cũ có `contactPhone = NULL`) cho thành viên đã đăng nhập.
- `GET /matches/:id/ratings` trả đánh giá đã gửi của tài khoản. `POST /matches/:id/ratings` nhận `{targetId,score}` với điểm từ 1 đến 5. Chỉ các thành viên khác nhau trong đội hình của kèo hoàn thành mới được đánh giá, một lượt cho mỗi cặp người và mỗi kèo.
- `POST /matches/:id/report` nhận `{reason}` của thành viên.
- `GET /moderation/reports`, `PATCH /moderation/reports/:id` là API quản trị. Quyết định dùng `{status:"dismissed"|"hidden"}`.
- `GET /ready` trả 503 nếu database chưa truy cập được hoặc thiếu bảng hay cột mà API cần.
- Giới hạn IP theo từng thao tác tài khoản được chia sẻ qua PostgreSQL. Đăng xuất thu hồi phiên hiện tại. Đổi mật khẩu thu hồi mọi phiên.
