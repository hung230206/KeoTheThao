# Bàn giao phần việc Người 2 — Tìm đồng đội và xử lý yêu cầu tham gia

- **Nhánh:** `hungdeptrai` (xuất phát từ commit mốc `80f4685`)
- **Phạm vi:** Trang `/tim-dong-doi`, tạo/sửa kèo bóng đá sân 5 & 7 tại Cần Thơ, lọc kết hợp, card kèo đồng đội, xin tham gia kèm số liên hệ riêng, chủ kèo duyệt/từ chối, rút ngay yêu cầu `pending` (bỏ mốc chờ 60 phút), giới hạn 3 yêu cầu chờ và chống overbooking bằng transaction PostgreSQL.

## 1. Hợp đồng dữ liệu & quy đổi số lượng

### Quy đổi `recruitmentCount` và `capacity`

DB tiếp tục lưu một nguồn duy nhất là `matches.capacity` (`2..100`) để tương thích roster hiện có:

```text
recruitmentCount = capacity - 1
acceptedCount    = count(join_requests where status = 'accepted')
playerCount      = acceptedCount + 1
spotsLeft        = max(0, recruitmentCount - acceptedCount)
capacity         = recruitmentCount + 1
```

- `POST /api/matches` ưu tiên nhận `recruitmentCount` (`1..99`, số người cần tuyển thêm không tính chủ kèo).
- Vẫn hỗ trợ client cũ gửi `capacity` (`2..100`); nếu gửi đồng thời cả hai mà `capacity !== recruitmentCount + 1` thì trả `400`.
- `fee` là tùy chọn (mặc định `0` khi tạo, giữ nguyên khi sửa nếu không gửi).
- `startsAt`, `from`, `to` bắt buộc theo ISO 8601 có múi giờ (`Z` hoặc `±HH:MM`).

### Quyền truy cập số liên hệ (`contactPhone`)

- `matches.contactPhone` và `join_requests.contactPhone` đều dùng `select: false` ở TypeORM entity; serializer public card dùng allowlist trường cố định, không spread entity nên không bao giờ lộ số liên hệ ở danh sách/chi tiết công khai hay `GET /api/matches/mine`.
- `GET /api/matches/:id/contact` (cần đăng nhập): trả `{ phoneNumber: match.contactPhone ?? match.host.phoneNumber ?? null }` (fallback số tài khoản host cho kèo cũ trước migration).
- `GET /api/matches/:id/requests` (chỉ chủ kèo, `403` cho người ngoài): trả mỗi yêu cầu kèm `contactPhone` (`null` cho yêu cầu cũ → UI hiển thị `"Chưa có số liên hệ"`).
- `GET /api/matches/:id/requests/me` (chính người gửi, `401` chưa đăng nhập, `404` nếu chưa gửi yêu cầu): trả chi tiết yêu cầu của chính tài khoản gồm `contactPhone` đã gửi.
- Chuẩn hóa số điện thoại dùng chung helper `normalizePhone` (`0...` → `+84...`, bỏ khoảng trắng/chấm/gạch, kiểm `/^\+84[35789]\d{8}$/`).

### Quy tắc thời gian và bộ lọc

- Helper dùng chung tại `apps/web/src/lib/match-time.ts`:
  - `status === "cancelled"` → **Đã hủy**
  - `status === "completed" || now >= start + durationMinutes * 60_000` → **Đã kết thúc**
  - `now < start` → **Chưa bắt đầu**
  - Ngược lại → **Đang diễn ra**
- `useNow` (`apps/web/src/lib/use-now.ts`) nhận mốc `[startMs, endMs]` để tự chuyển nhãn đúng thời điểm bắt đầu/kết thúc mà không cần tải lại trang.
- Bộ lọc ngày Việt Nam tạo khoảng nửa mở `[YYYY-MM-DDT00:00:00+07:00, NEXT_DAYT00:00:00+07:00)`; API dùng `m.startsAt >= :from` và `m.startsAt < :to`.

### Rút yêu cầu ngay (đã bỏ hoàn toàn mốc chờ 60 phút)

- Đã xóa `WITHDRAW_WAIT_MS`, `withdrawAt`, `withdrawAvailableAt` ở `apps/api/src/matches/matches.service.ts`, types ở `apps/web/src/lib/api.ts`, và countdown/`canWithdraw` ở `apps/web/src/components/match-detail.tsx`.
- Yêu cầu `pending` của chính người gửi được rút ngay lập tức (kể cả sau `startsAt` nếu vẫn còn `pending`), giải phóng ngay 1 suất trong giới hạn 3 yêu cầu chờ.
- Yêu cầu `accepted` vẫn giữ luật baseline: chỉ rời kèo khi trận còn `open` và trước giờ bắt đầu.

## 2. Migration mới

- File: `apps/api/src/database/migrations/1793059206000-TeammateContracts.ts`
- Thay đổi:
  - Thêm `matches."matchType" varchar(20) NOT NULL DEFAULT 'teammate'` + `CHECK ("matchType" IN ('teammate','opponent'))`.
  - Thêm `matches."contactPhone" varchar(12) NULL`.
  - Tạo index `matches_teammate_discovery ON matches ("matchType", sport, status, "startsAt")`.
  - Thêm `join_requests."contactPhone" varchar(12) NULL`.
- Chạy migration: `npm run api:migration:run`
- Rollback 1 bước: `npm run api:migration:revert`
- Dữ liệu legacy: giữ nguyên tất cả bản ghi cũ (`matchType` mặc định `'teammate'`, `contactPhone = NULL`, không sửa `pitchSize` hay đổi môn cũ).

## 3. Ví dụ payload đã qua kiểm thử

### Card công khai (`GET /api/matches?matchType=teammate&sport=football&pitchSize=5&district=Ninh%20Ki%E1%BB%81u&level=intermediate&from=...&to=...`)

```json
{
  "id": "uuid",
  "hostId": "uuid",
  "matchType": "teammate",
  "title": "Tuyển 3 bạn đá sân 5 Ninh Kiều",
  "sport": "football",
  "pitchSize": 5,
  "level": "intermediate",
  "city": "Cần Thơ",
  "district": "Ninh Kiều",
  "venue": "Sân Ninh Kiều A",
  "address": "100 Đường 30/4, Ninh Kiều",
  "startsAt": "2030-06-10T12:00:00.000Z",
  "durationMinutes": 90,
  "capacity": 4,
  "recruitmentCount": 3,
  "acceptedCount": 0,
  "fee": 0,
  "description": "Mang áo sáng màu",
  "status": "open",
  "host": {
    "id": "uuid",
    "name": "Chủ kèo",
    "city": "Cần Thơ",
    "sports": ["football"],
    "reputation": null
  },
  "playerCount": 1,
  "spotsLeft": 3,
  "positions": [{ "id": "uuid", "name": "Thủ môn", "quantity": 1, "filled": 0 }],
  "participants": [{ "id": "uuid", "name": "Chủ kèo", "city": "Cần Thơ", "sports": ["football"], "reputation": null }]
}
```

### Lát dữ liệu `GET /api/matches/mine` giao Người 3

```json
{
  "hosted": [
    {
      "id": "uuid",
      "matchType": "teammate",
      "title": "...",
      "pitchSize": 5,
      "spotsLeft": 3,
      "recruitmentCount": 3,
      "pendingCount": 1
    }
  ],
  "requests": [
    {
      "id": "uuid",
      "status": "cancelled",
      "message": "Mình đá hậu vệ",
      "positionId": null,
      "position": null,
      "match": { "id": "uuid", "matchType": "teammate", "spotsLeft": 3 }
    }
  ]
}
```

- `hosted` không lọc bỏ `matchType: "opponent"` để sẵn sàng ghép union với phần Người 3.
- `requests` giữ nguyên các yêu cầu `rejected` và `cancelled` để tra cứu trong tab **Tôi xin tham gia**.

## 4. Điểm ghép và phụ thuộc liên nhánh

- **Với Người 1 (Hồ sơ công khai & SMS thật):**
  - `MatchCard` và `MatchDetail` dùng `next/link` trỏ tên chủ kèo/thành viên tới `/users/${id}`. Route `/users/:id` và `GET /api/users/:id` thuộc nhánh Người 1 chưa ghép nên chỉ mới kiểm tra đúng thuộc tính `href` trong DOM và không xung đột click modal; chưa nghiệm thu trang đích hồ sơ công khai end-to-end.
  - Luồng đăng ký/quên mật khẩu SMS thật (Twilio Verify) thuộc nhánh Người 1; kiểm thử tự động nhánh này dùng cơ chế OTP test baseline.
- **Với Người 3 (Tìm đối thủ, Kèo của tôi & Lịch sử):**
  - Kèo `matchType: "opponent"` bị chặn rõ ràng (`400`) khi gọi endpoint xin tham gia cá nhân (`/requests`, `/requests/me`).
  - Người 3 có thể tái sử dụng trực tiếp `MatchCard`, `getMatchTimeStatus`/`getMatchTimeLabel` (`apps/web/src/lib/match-time.ts`) và bổ sung khóa `opponents` vào `GET /api/matches/mine` cùng endpoint `GET /api/matches/history`.

## 5. Kết quả kiểm tra thực tế

- `npm run lint`: qua cả `apps/api` và `apps/web` (0 lỗi, 0 cảnh báo).
- `npm test`: qua 2/2 unit test API + 6/6 unit test Web (gồm boundary `getMatchTimeStatus`, `vietnamDayRange`, `validateVietnamPhone`, `getRecruitmentCount`/`getAcceptedCount`).
- `npm run build`: build NestJS và Next.js 16 production (`/`, `/tim-dong-doi`) qua hoàn toàn.
- `npm run test:e2e`: qua 14/14 test tích hợp HTTP trên PostgreSQL 17 thật (bao phủ toàn bộ ma trận API-01 đến API-17, schema diff = 0, concurrency 4 pending đồng thời, tranh chấp suất cuối/quota, host duyệt đồng thời user rút, upgrade migration giữ dữ liệu legacy, revert & reapply).
- Kiểm thử trình duyệt trực tiếp trên `http://localhost:3000/tim-dong-doi`: qua 10/10 bước (tải danh sách chỉ bóng đá đồng đội, bộ lọc kết hợp + đồng bộ URL + reload + reset, đăng nhập host, tạo kèo sân 7 `recruitmentCount=3` + số liên hệ riêng, sửa kèo nạp đúng số cũ, đăng nhập người chơi, deep-link `?match=<id>` + reload, xin tham gia kèm số liên hệ, rút ngay không còn 60 phút, gửi lại, host xem số liên hệ dạng `tel:` và duyệt cập nhật `Còn tuyển 2/3 người`, kiểm tra responsive desktop 1280px & mobile 390px không tràn ngang, 0 lỗi console).
