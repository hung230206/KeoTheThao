export const footballPositions = {
  GK: "Thủ môn",
  DF: "Hậu vệ",
  MF: "Tiền vệ",
  FW: "Tiền đạo",
};
export const genders = { male: "Nam", female: "Nữ", other: "Khác" };
export const levels = {
  all: "Mọi trình độ",
  beginner: "Mới bắt đầu",
  intermediate: "Trung bình",
  advanced: "Nâng cao",
};
export type SportId = "football";
export type MatchType = "teammate" | "opponent";
export type OpponentStatus = "looking" | "matched";
export type HistoryRole = "host" | "player" | "opponent";
export type Level = keyof typeof levels;
export type PublicProfile = {
  id: string;
  name: string;
  avatarUrl: string | null;
  age: number | null;
  gender: keyof typeof genders | null;
  level: Level;
  preferredPositions: (keyof typeof footballPositions)[];
};
export type User = {
  id: string;
  name: string;
  city: string;
  sports: string[];
  phoneNumber?: string;
  moderator?: boolean;
  reputation?: { average: number; count: number } | null;
  bio?: string;
};
export type Account = User & PublicProfile;
export type SelectedOpponent = {
  id: string;
  name: string;
  teamName: string;
  reputation?: { average: number; count: number } | null;
};
export type Position = {
  id: string;
  name: string;
  quantity: number;
  filled: number;
};
export type Match = {
  id: string;
  hostId: string;
  matchType: MatchType;
  opponentStatus: OpponentStatus | null;
  selectedOpponent?: SelectedOpponent | null;
  myRole?: HistoryRole;
  host: User;
  title: string;
  sport: SportId;
  pitchSize: 5 | 7 | null;
  level: Level;
  city: string;
  district: string;
  venue: string;
  address: string;
  startsAt: string;
  durationMinutes: number;
  /** @deprecated Prefer recruitmentCount (capacity = recruitmentCount + 1). */
  capacity: number;
  recruitmentCount: number;
  acceptedCount?: number;
  fee: number;
  description: string;
  status: "open" | "cancelled" | "completed";
  playerCount: number;
  spotsLeft: number;
  positions: Position[];
  participants: User[];
  pendingCount?: number;
};
export type RequestStatus = "pending" | "accepted" | "rejected" | "cancelled";
export type JoinRequest = {
  id: string;
  status: RequestStatus;
  message: string;
  teamName?: string;
  positionId: string | null;
  position: string | null;
  match: Match;
};
export type OwnJoinRequest = {
  id: string;
  matchId: string;
  userId: string;
  status: RequestStatus;
  message: string;
  teamName?: string;
  contactPhone: string | null;
  positionId: string | null;
  position: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
};
export type HostRequest = {
  id: string;
  status: RequestStatus;
  message: string;
  teamName?: string;
  contactPhone: string | null;
  user: User;
  position: { id: string; name: string } | null;
};
export type Mine = {
  hosted: Match[];
  requests: JoinRequest[];
  opponents: Match[];
};
export type HistoryPage = {
  items: Match[];
  total: number;
  page: number;
  limit: number;
};
export const requestLabels: Record<RequestStatus, string> = {
  pending: "Chờ duyệt",
  accepted: "Đã có suất",
  rejected: "Chưa được duyệt",
  cancelled: "Đã hủy yêu cầu",
};
export const opponentRequestLabels: Record<RequestStatus, string> = {
  pending: "Chờ chọn đối thủ",
  accepted: "Đã được chọn làm đối thủ",
  rejected: "Chưa được chọn",
  cancelled: "Đã rút yêu cầu",
};
export const opponentStatusLabels: Record<OpponentStatus, string> = {
  looking: "Đang tìm đối thủ",
  matched: "Đã chọn đối thủ",
};
export const historyRoleLabels: Record<HistoryRole, string> = {
  host: "Tôi tổ chức",
  player: "Đã có suất tham gia",
  opponent: "Đã được chọn làm đối thủ",
};
export function requestLabelFor(
  request: Pick<JoinRequest, "status" | "match">,
): string {
  if (request.match.status === "cancelled") return "Kèo đã bị hủy";
  return request.match.matchType === "opponent"
    ? opponentRequestLabels[request.status]
    : requestLabels[request.status];
}

export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      "X-KT-Client": "web",
      ...options.headers,
    },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(
      Array.isArray(data?.message)
        ? data.message.join(" · ")
        : (data?.message ?? "Không kết nối được máy chủ. Vui lòng thử lại."),
    );
  return data as T;
}
export const money = (fee: number) =>
  fee === 0 ? "Miễn phí" : new Intl.NumberFormat("vi-VN").format(fee) + "đ";

export const dateLabel = (date: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(date));
export const timeLabel = (date: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(date));
export const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
