export const MARKET_CITY = "Cần Thơ";
export const MATCH_TYPES = ["teammate", "opponent"] as const;
export type MatchType = (typeof MATCH_TYPES)[number];
export const OPPONENT_STATUSES = ["looking", "matched"] as const;
export type OpponentStatus = (typeof OPPONENT_STATUSES)[number];
export const SPORTS = [
  "football",
  "badminton",
  "basketball",
  "volleyball",
  "tennis",
  "pickleball",
] as const;
export const PITCH_SIZES = [5, 7] as const;
export type PitchSize = (typeof PITCH_SIZES)[number];
export const LEVELS = ["all", "beginner", "intermediate", "advanced"] as const;
export type Sport = (typeof SPORTS)[number];
export type Level = (typeof LEVELS)[number];
export type RequestStatus = "pending" | "accepted" | "rejected" | "cancelled";
export type MatchStatus = "open" | "cancelled" | "completed";
