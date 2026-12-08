import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  Matches,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import {
  FOOTBALL_POSITIONS,
  GENDERS,
  LEVELS,
  MATCH_TYPES,
  OPPONENT_STATUSES,
  PITCH_SIZES,
  type FootballPosition,
  type Gender,
  type Level,
  type MatchType,
  type OpponentStatus,
  type PitchSize,
} from "./constants";

const trim = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;

export const PHONE_REGEX = /^\+84[35789]\d{8}$/;
export const ISO_WITH_TIMEZONE_REGEX = /(?:Z|[+-]\d{2}:?\d{2})$/i;

export function normalizePhone(value: unknown) {
  if (typeof value !== "string") return value;
  const compact = value.trim().replace(/[ .-]/g, "");
  return compact.startsWith("0") ? "+84" + compact.slice(1) : compact;
}

const transformPhone = ({ value }: { value: unknown }) => normalizePhone(value);

export class PhoneDto {
  @Transform(transformPhone)
  @Matches(PHONE_REGEX, {
    message: "Số điện thoại Việt Nam không hợp lệ.",
  })
  phoneNumber: string;
}
export class LoginDto extends PhoneDto {
  @IsString() @MinLength(8) @MaxLength(128) password: string;
}
export class ResetPasswordDto extends LoginDto {
  @Matches(/^\d{6}$/) code: string;
}
class ProfileFieldsDto {
  @Transform(trim) @IsString() @MinLength(2) @MaxLength(80) name: string;

  @IsOptional()
  @Transform(trim)
  @MaxLength(2048)
  @IsUrl({
    protocols: ["http", "https"],
    require_protocol: true,
    disallow_auth: true,
  })
  avatarUrl?: string | null;

  @IsOptional() @IsInt() @Min(1) @Max(120) age?: number | null;
  @IsOptional() @IsIn(GENDERS) gender?: Gender | null;

  @ValidateIf((_dto: unknown, value: unknown) => value !== undefined)
  @IsIn(LEVELS)
  level?: Level;

  @ValidateIf((_dto: unknown, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayUnique()
  @IsIn(FOOTBALL_POSITIONS, { each: true })
  preferredPositions?: FootballPosition[];
}

export class RegisterDto extends ProfileFieldsDto {
  @Transform(transformPhone)
  @Matches(PHONE_REGEX, {
    message: "Số điện thoại Việt Nam không hợp lệ.",
  })
  phoneNumber: string;
  @IsString() @MinLength(8) @MaxLength(128) password: string;
  @Matches(/^\d{6}$/) code: string;
}

export class ProfileDto extends ProfileFieldsDto {
  @ValidateIf((_dto: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  bio?: string;

  @ValidateIf((_dto: unknown, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(1)
  @IsIn(["football"], { each: true })
  sports?: "football"[];
}
export class PositionDto {
  @Transform(trim) @IsString() @MinLength(2) @MaxLength(60) name: string;
  @IsInt() @Min(1) @Max(99) quantity: number;
}
export class MatchDto {
  @IsOptional() @IsIn(MATCH_TYPES) matchType?: MatchType;
  @Transform(trim) @IsString() @MinLength(5) @MaxLength(120) title: string;
  @IsOptional() @IsIn(["football"]) sport?: "football";
  @ValidateIf((_dto: unknown, value: unknown) => value !== undefined)
  @IsIn(PITCH_SIZES, { message: "Chọn sân bóng đá 5 hoặc 7 người." })
  pitchSize?: PitchSize;
  @IsOptional() @IsIn(LEVELS) level?: Level;
  @Transform(trim) @IsString() @MinLength(2) @MaxLength(80) district: string;
  @Transform(trim) @IsString() @MinLength(2) @MaxLength(160) venue: string;
  @Transform(trim) @IsString() @MinLength(5) @MaxLength(240) address: string;
  @IsISO8601({ strict: true })
  @Matches(ISO_WITH_TIMEZONE_REGEX, {
    message: "Thời gian bắt đầu phải theo chuẩn ISO 8601 có múi giờ.",
  })
  startsAt: string;
  @IsInt() @Min(30) @Max(360) durationMinutes: number;
  @ValidateIf((_dto: unknown, value: unknown) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(99)
  recruitmentCount?: number;
  @ValidateIf((_dto: unknown, value: unknown) => value !== undefined)
  @IsInt()
  @Min(2)
  @Max(100)
  capacity?: number;
  @IsOptional() @IsInt() @Min(0) @Max(10000000) fee?: number;
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(3000)
  description?: string;
  @Transform(transformPhone)
  @Matches(PHONE_REGEX, {
    message: "Số điện thoại liên hệ Việt Nam không hợp lệ.",
  })
  contactPhone: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => PositionDto)
  positions?: PositionDto[];
}
export class EditMatchDto {
  @Transform(trim) @IsString() @MinLength(5) @MaxLength(120) title: string;
  @ValidateIf((_dto: unknown, value: unknown) => value !== undefined)
  @IsIn(PITCH_SIZES, { message: "Chọn sân bóng đá 5 hoặc 7 người." })
  pitchSize?: PitchSize;
  @IsIn(LEVELS) level: Level;
  @Transform(trim) @IsString() @MinLength(2) @MaxLength(80) district: string;
  @Transform(trim) @IsString() @MinLength(2) @MaxLength(160) venue: string;
  @Transform(trim) @IsString() @MinLength(5) @MaxLength(240) address: string;
  @IsISO8601({ strict: true })
  @Matches(ISO_WITH_TIMEZONE_REGEX, {
    message: "Thời gian bắt đầu phải theo chuẩn ISO 8601 có múi giờ.",
  })
  startsAt: string;
  @IsInt() @Min(30) @Max(360) durationMinutes: number;
  @IsOptional() @IsInt() @Min(0) @Max(10000000) fee?: number;
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(3000)
  description?: string;
  @ValidateIf((_dto: unknown, value: unknown) => value !== undefined)
  @Transform(transformPhone)
  @Matches(PHONE_REGEX, {
    message: "Số điện thoại liên hệ Việt Nam không hợp lệ.",
  })
  contactPhone?: string;
}
export class JoinDto {
  @IsOptional() @IsUUID() positionId?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(500) message?: string;
  @Transform(transformPhone)
  @Matches(PHONE_REGEX, {
    message: "Số điện thoại liên hệ Việt Nam không hợp lệ.",
  })
  contactPhone: string;
}
export class OpponentRequestDto {
  @IsOptional() @Transform(trim) @IsString() @MaxLength(80) teamName?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(500) message?: string;
  @ValidateIf((_dto: unknown, value: unknown) => value !== undefined)
  @Transform(transformPhone)
  @Matches(PHONE_REGEX, {
    message: "Số điện thoại liên hệ Việt Nam không hợp lệ.",
  })
  contactPhone?: string;
}
export class RatingDto {
  @IsUUID() targetId: string;
  @IsInt() @Min(1) @Max(5) score: number;
}
export class DecisionDto {
  @IsIn(["accepted", "rejected"]) status: "accepted" | "rejected";
}
export class StatusDto {
  @IsIn(["cancelled", "completed"]) status: "cancelled" | "completed";
}
export class ListMatchesDto {
  @IsOptional() @IsIn(MATCH_TYPES) matchType?: MatchType;
  @IsOptional() @IsIn(["football"]) sport?: "football";
  @ValidateIf((_dto: unknown, value: unknown) => value !== undefined)
  @Type(() => Number)
  @IsInt()
  @IsIn(PITCH_SIZES, { message: "Chọn sân bóng đá 5 hoặc 7 người." })
  pitchSize?: PitchSize;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(80) district?: string;
  @IsOptional() @IsIn(LEVELS) level?: Level;
  @IsOptional() @IsIn(OPPONENT_STATUSES) opponentStatus?: OpponentStatus;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(120) q?: string;
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(ISO_WITH_TIMEZONE_REGEX, {
    message: "Mốc thời gian from phải theo chuẩn ISO 8601 có múi giờ.",
  })
  from?: string;
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(ISO_WITH_TIMEZONE_REGEX, {
    message: "Mốc thời gian to phải theo chuẩn ISO 8601 có múi giờ.",
  })
  to?: string;
  @IsOptional() @IsIn(["true", "false"]) available?: string;
  @IsOptional() @IsIn(["soonest", "newest", "fee"]) sort?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10000) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(30) limit = 12;
}
export class HistoryMatchesDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10000) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(30) limit = 12;
}
