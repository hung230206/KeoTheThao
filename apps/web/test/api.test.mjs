import { test } from "node:test";
import assert from "node:assert/strict";
import {
  api,
  dateLabel,
  initials,
  money,
  opponentStatusLabels,
  requestLabelFor,
  timeLabel,
} from "../src/lib/api.ts";
import {
  getMatchTimeStatus,
  matchTimeStatusLabels,
} from "../src/lib/match-time.ts";

test("match times always use Vietnam timezone, including a UTC date boundary", () => {
  assert.match(dateLabel("2026-10-27T18:30:00Z"), /28\/10/);
  assert.equal(timeLabel("2026-10-27T18:30:00Z"), "01:30");
  assert.equal(money(0), "Miễn phí");
  assert.equal(money(70000), "70.000đ");
  assert.equal(initials("Nguyễn Minh Anh"), "MA");
});
test("API sends the session and CSRF header and exposes server validation messages", async (t) => {
  let sent;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    sent = { url, options };
    return new Response(
      JSON.stringify({ message: ["Invalid date", "Invalid capacity"] }),
      { status: 400 },
    );
  });
  await assert.rejects(
    api("/matches", { method: "POST", body: "{}" }),
    /Invalid date · Invalid capacity/,
  );
  assert.equal(sent.url, "/api/matches");
  assert.equal(sent.options.headers["X-KT-Client"], "web");
  assert.equal(sent.options.credentials, "same-origin");
});
test("match time status prioritizes cancelled, then ended/completed, then ongoing/upcoming at exact boundaries", () => {
  const start = Date.parse("2026-12-10T19:00:00+07:00");
  const end = start + 90 * 60_000;
  const base = {
    startsAt: "2026-12-10T19:00:00+07:00",
    durationMinutes: 90,
  };
  assert.equal(
    getMatchTimeStatus({ ...base, status: "cancelled" }, start - 60_000),
    "cancelled",
  );
  assert.equal(
    matchTimeStatusLabels[
      getMatchTimeStatus({ ...base, status: "cancelled" }, end + 60_000)
    ],
    "Đã hủy",
  );
  assert.equal(
    matchTimeStatusLabels[
      getMatchTimeStatus({ ...base, status: "completed" }, start + 10_000)
    ],
    "Đã kết thúc",
  );
  assert.equal(
    matchTimeStatusLabels[
      getMatchTimeStatus({ ...base, status: "open" }, start - 1)
    ],
    "Chưa bắt đầu",
  );
  assert.equal(
    matchTimeStatusLabels[
      getMatchTimeStatus({ ...base, status: "open" }, start)
    ],
    "Đang diễn ra",
  );
  assert.equal(
    matchTimeStatusLabels[
      getMatchTimeStatus({ ...base, status: "open" }, end - 1)
    ],
    "Đang diễn ra",
  );
  assert.equal(
    matchTimeStatusLabels[getMatchTimeStatus({ ...base, status: "open" }, end)],
    "Đã kết thúc",
  );
  assert.equal(opponentStatusLabels.looking, "Đang tìm đối thủ");
  assert.equal(opponentStatusLabels.matched, "Đã chọn đối thủ");
  assert.equal(
    requestLabelFor({
      status: "accepted",
      match: { matchType: "opponent", status: "open" },
    }),
    "Đã được chọn làm đối thủ",
  );
  assert.equal(
    requestLabelFor({
      status: "rejected",
      match: { matchType: "opponent", status: "open" },
    }),
    "Chưa được chọn",
  );
  assert.equal(
    requestLabelFor({
      status: "accepted",
      match: { matchType: "opponent", status: "cancelled" },
    }),
    "Kèo đã bị hủy",
  );
});
