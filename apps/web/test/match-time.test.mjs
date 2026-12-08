import { test } from "node:test";
import assert from "node:assert/strict";
import {
  getAcceptedCount,
  getMatchTimeBoundaries,
  getMatchTimeLabel,
  getMatchTimeStatus,
  getRecruitmentCount,
  tomorrowEveningInVietnam,
  validateVietnamPhone,
  vietnamDateTimeValue,
  vietnamDayRange,
} from "../src/lib/match-time.ts";

test("match forms use Vietnam local time across a UTC date boundary", () => {
  const now = new Date("2026-12-31T18:30:00Z");
  assert.equal(vietnamDateTimeValue(now), "2027-01-01T01:30");
  assert.equal(tomorrowEveningInVietnam(now.getTime()), "2027-01-02T19:00");
});

test("match time status respects exact start and end boundaries and status precedence", () => {
  const startsAt = "2026-12-20T19:00:00+07:00";
  const durationMinutes = 90;
  const openMatch = { status: "open", startsAt, durationMinutes };
  const [startMs, endMs] = getMatchTimeBoundaries(openMatch);

  assert.equal(getMatchTimeStatus(openMatch, startMs - 1), "upcoming");
  assert.equal(getMatchTimeLabel(openMatch, startMs - 1), "Chưa bắt đầu");

  assert.equal(getMatchTimeStatus(openMatch, startMs), "ongoing");
  assert.equal(getMatchTimeLabel(openMatch, startMs), "Đang diễn ra");

  assert.equal(getMatchTimeStatus(openMatch, startMs + 45 * 60_000), "ongoing");
  assert.equal(getMatchTimeStatus(openMatch, endMs - 1), "ongoing");

  assert.equal(getMatchTimeStatus(openMatch, endMs), "ended");
  assert.equal(getMatchTimeLabel(openMatch, endMs), "Đã kết thúc");

  assert.equal(getMatchTimeStatus(openMatch, endMs + 60_000), "ended");

  const cancelled = { status: "cancelled", startsAt, durationMinutes };
  assert.equal(getMatchTimeStatus(cancelled, startMs - 10_000), "cancelled");
  assert.equal(getMatchTimeStatus(cancelled, startMs + 10_000), "cancelled");
  assert.equal(getMatchTimeStatus(cancelled, endMs + 10_000), "cancelled");
  assert.equal(getMatchTimeLabel(cancelled, endMs + 10_000), "Đã hủy");

  const completed = { status: "completed", startsAt, durationMinutes };
  assert.equal(getMatchTimeStatus(completed, startMs + 10_000), "ended");
  assert.equal(getMatchTimeLabel(completed, startMs + 10_000), "Đã kết thúc");
});

test("vietnamDayRange builds half-open [from, to) UTC+7 boundaries including year/leap rollover", () => {
  assert.deepEqual(vietnamDayRange("2026-12-08"), {
    from: "2026-12-08T00:00:00+07:00",
    to: "2026-12-09T00:00:00+07:00",
  });
  assert.deepEqual(vietnamDayRange("2026-12-31"), {
    from: "2026-12-31T00:00:00+07:00",
    to: "2027-01-01T00:00:00+07:00",
  });
  assert.deepEqual(vietnamDayRange("2028-02-28"), {
    from: "2028-02-28T00:00:00+07:00",
    to: "2028-02-29T00:00:00+07:00",
  });
  assert.equal(vietnamDayRange("2026-02-30"), null);
  assert.equal(vietnamDayRange("invalid"), null);
});

test("validateVietnamPhone normalizes spaces/dots/hyphens and rejects invalid numbers", () => {
  assert.equal(validateVietnamPhone("0901 234 567"), "+84901234567");
  assert.equal(validateVietnamPhone("0901.234-567"), "+84901234567");
  assert.equal(validateVietnamPhone("+84 351 234 567"), "+84351234567");
  assert.equal(validateVietnamPhone("0123456789"), null);
  assert.equal(validateVietnamPhone("09012345"), null);
  assert.equal(validateVietnamPhone(""), null);
});

test("recruitment and accepted count helpers map capacity without double-counting host", () => {
  assert.equal(getRecruitmentCount({ capacity: 4, recruitmentCount: 3 }), 3);
  assert.equal(getRecruitmentCount({ capacity: 4 }), 3);
  assert.equal(getAcceptedCount({ playerCount: 2, acceptedCount: 1 }), 1);
  assert.equal(getAcceptedCount({ playerCount: 1 }), 0);
});
