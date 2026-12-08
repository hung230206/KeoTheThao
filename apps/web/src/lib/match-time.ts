export type MatchTimeStatus = "upcoming" | "ongoing" | "ended" | "cancelled";

export const matchTimeStatusLabels: Record<MatchTimeStatus, string> = {
  upcoming: "Chưa bắt đầu",
  ongoing: "Đang diễn ra",
  ended: "Đã kết thúc",
  cancelled: "Đã hủy",
};

export const CAN_THO_DISTRICTS = [
  "Ninh Kiều",
  "Bình Thủy",
  "Cái Răng",
  "Ô Môn",
  "Thốt Nốt",
  "Phong Điền",
  "Cờ Đỏ",
  "Vĩnh Thạnh",
  "Thới Lai",
] as const;

export const PHONE_REGEX = /^\+84[35789]\d{8}$/;

export function normalizeVietnamPhone(input: string): string {
  const compact = input.trim().replace(/[ .-]/g, "");
  return compact.startsWith("0") ? "+84" + compact.slice(1) : compact;
}

export function validateVietnamPhone(input: string): string | null {
  const normalized = normalizeVietnamPhone(input);
  return PHONE_REGEX.test(normalized) ? normalized : null;
}

export function getMatchTimeStatus(
  match: {
    status: "open" | "cancelled" | "completed";
    startsAt: string;
    durationMinutes: number;
  },
  now: number = Date.now(),
): MatchTimeStatus {
  if (match.status === "cancelled") return "cancelled";
  const startMs = new Date(match.startsAt).getTime();
  const endMs = startMs + match.durationMinutes * 60_000;
  if (match.status === "completed" || now >= endMs) return "ended";
  if (now < startMs) return "upcoming";
  return "ongoing";
}

export function getMatchTimeLabel(
  match: {
    status: "open" | "cancelled" | "completed";
    startsAt: string;
    durationMinutes: number;
  },
  now: number = Date.now(),
): string {
  return matchTimeStatusLabels[getMatchTimeStatus(match, now)];
}

export function getMatchTimeBoundaries(match: {
  startsAt: string;
  durationMinutes: number;
}): [number, number] {
  const startMs = new Date(match.startsAt).getTime();
  return [startMs, startMs + match.durationMinutes * 60_000];
}

const vietnamOffsetMs = 7 * 60 * 60 * 1000;

export function vietnamDateTimeValue(date: Date) {
  return new Date(date.getTime() + vietnamOffsetMs).toISOString().slice(0, 16);
}

export function tomorrowEveningInVietnam(now = Date.now()) {
  const date = new Date(now + vietnamOffsetMs);
  date.setUTCDate(date.getUTCDate() + 1);
  date.setUTCHours(19, 0, 0, 0);
  return date.toISOString().slice(0, 16);
}

export function vietnamDayRange(
  dateStr: string,
): { from: string; to: string } | null {
  const parsed = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!parsed) return null;
  const year = Number(parsed[1]);
  const month = Number(parsed[2]);
  const day = Number(parsed[3]);
  const start = new Date(Date.UTC(year, month - 1, day));
  if (
    start.getUTCFullYear() !== year ||
    start.getUTCMonth() !== month - 1 ||
    start.getUTCDate() !== day
  )
    return null;
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const nextStr = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`;
  return {
    from: `${dateStr.trim()}T00:00:00+07:00`,
    to: `${nextStr}T00:00:00+07:00`,
  };
}

export function getRecruitmentCount(match: {
  capacity: number;
  recruitmentCount?: number;
}): number {
  return match.recruitmentCount ?? Math.max(0, match.capacity - 1);
}

export function getAcceptedCount(match: {
  playerCount: number;
  acceptedCount?: number;
}): number {
  return match.acceptedCount ?? Math.max(0, match.playerCount - 1);
}
