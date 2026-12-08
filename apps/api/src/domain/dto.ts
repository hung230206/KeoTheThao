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
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import {
  LEVELS,
  MATCH_TYPES,
  OPPONENT_STATUSES,
  PITCH_SIZES,
  SPORTS,
  type Level,
  type MatchType,
  type OpponentStatus,
  type PitchSize,
  type Sport,
} from "./constants";

const trim = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;

const normalizePhone = ({ value }: { value: unknown }) => {
  if (typeof value !== "string") return value;
  const compact = value.trim().replace(/[ .-]/g, "");
  return compact.startsWith("0") ? "+84" + compact.slice(1) : compact;
};

export class PhoneDto {
  @Transform(normalizePhone)
  @Matches(/^\+84[35789]\d{8}$/, {
    message: "Số điện thoại Việt Nam không hợp lệ.",
  })
  phoneNumber: string;
}
export class LoginDto extends PhoneDto {
  @IsString() @MinLength(8) @MaxLength(128) password: string;
}
export class RegisterDto extends LoginDto {
  @Matches(/^\d{6}$/) code: string;
  @Transform(trim) @IsString() @MinLength(2) @MaxLength(80) name: string;
}
export class ResetPasswordDto extends LoginDto {
  @Matches(/^\d{6}$/) code: string;
}
export class ProfileDto {
  @Transform(trim) @IsString() @MinLength(2) @MaxLength(80) name: string;
  @Transform(trim) @IsString() @MaxLength(500) bio: string;
  @IsArray()
  @ArrayMaxSize(6)
  @ArrayUnique()
  @IsIn(SPORTS, { each: true })
  sports: Sport[];
}
export class PositionDto {
  @Transform(trim) @IsString() @MinLength(2) @MaxLength(60) name: string;
  @IsInt() @Min(1) @Max(99) quantity: number;
}
export class MatchDto {
  @IsOptional() @IsIn(MATCH_TYPES) matchType?: MatchType;
  @Transform(trim) @IsString() @MinLength(5) @MaxLength(120) title: string;
  @ValidateIf(
    (dto: MatchDto) => dto.matchType !== "opponent" || dto.sport !== undefined,
  )
  @IsIn(SPORTS)
  sport?: Sport;
  @ValidateIf((_dto: unknown, value: unknown) => value !== undefined)
  @IsIn(PITCH_SIZES, { message: "Chọn sân bóng đá 5 hoặc 7 người." })
  pitchSize?: PitchSize;
  @IsIn(LEVELS) level: Level;
  @Transform(trim) @IsString() @MinLength(2) @MaxLength(80) district: string;
  @Transform(trim) @IsString() @MinLength(2) @MaxLength(160) venue: string;
  @Transform(trim) @IsString() @MinLength(5) @MaxLength(240) address: string;
  @IsISO8601({ strict: true }) startsAt: string;
  @IsInt() @Min(30) @Max(360) durationMinutes: number;
  @ValidateIf(
    (dto: MatchDto) =>
      dto.matchType !== "opponent" || dto.capacity !== undefined,
  )
  @IsInt()
  @Min(2)
  @Max(100)
  capacity?: number;
  @ValidateIf(
    (dto: MatchDto) => dto.matchType !== "opponent" || dto.fee !== undefined,
  )
  @IsInt()
  @Min(0)
  @Max(10000000)
  fee?: number;
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(3000)
  description?: string;
  @ValidateIf(
    (dto: MatchDto) =>
      dto.matchType === "opponent" || dto.contactPhone !== undefined,
  )
  @Transform(normalizePhone)
  @Matches(/^\+84[35789]\d{8}$/, {
    message: "Số điện thoại liên hệ Việt Nam không hợp lệ.",
  })
  contactPhone?: string;
  @ValidateIf(
    (dto: MatchDto) =>
      dto.matchType !== "opponent" || dto.positions !== undefined,
  )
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
  @IsISO8601({ strict: true }) startsAt: string;
  @IsInt() @Min(30) @Max(360) durationMinutes: number;
  @IsOptional() @IsInt() @Min(0) @Max(10000000) fee?: number;
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(3000)
  description?: string;
  @IsOptional()
  @Transform(normalizePhone)
  @Matches(/^\+84[35789]\d{8}$/, {
    message: "Số điện thoại liên hệ Việt Nam không hợp lệ.",
  })
  contactPhone?: string;
}
export class JoinDto {
  @IsOptional() @IsUUID() positionId?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(500) message?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(80) teamName?: string;
  @IsOptional()
  @Transform(normalizePhone)
  @Matches(/^\+84[35789]\d{8}$/, {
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
  @IsOptional() @IsIn(SPORTS) sport?: Sport;
  @IsOptional() @Type(() => Number) @IsIn(PITCH_SIZES) pitchSize?: PitchSize;
  @IsOptional() @IsIn(LEVELS) level?: Level;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(80) district?: string;
  @IsOptional() @IsIn(OPPONENT_STATUSES) opponentStatus?: OpponentStatus;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(120) q?: string;
  @IsOptional() @IsISO8601({ strict: true }) from?: string;
  @IsOptional() @IsISO8601({ strict: true }) to?: string;
  @IsOptional() @IsIn(["true", "false"]) available?: string;
  @IsOptional() @IsIn(["soonest", "newest", "fee"]) sort?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10000) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(30) limit = 12;
}
export class HistoryMatchesDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10000) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(30) limit = 12;
}
