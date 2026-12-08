import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { IsIn, IsString, MaxLength, MinLength } from "class-validator";
import { Transform } from "class-transformer";
import { DataSource, EntityManager } from "typeorm";
import { AuthGuard, CurrentUser } from "../auth/auth";
import { MARKET_CITY } from "../domain/constants";
import { JoinRequest } from "../domain/join-request.entity";
import { Match } from "../domain/match.entity";
import { User } from "../domain/user.entity";

type MatchEvent =
  "accepted" | "rejected" | "cancelled" | "rescheduled" | "moderated";

export async function notifyMatch(
  db: EntityManager,
  match: Match,
  event: MatchEvent,
  userIds: string[],
) {
  if (userIds.length)
    await db.query(
      `
    INSERT INTO notifications ("userId", "matchId", event, title)
    SELECT DISTINCT id, $2::uuid, $3::varchar, $4::varchar FROM unnest($1::uuid[]) AS recipients(id)
  `,
      [userIds, match.id, event, match.title],
    );
}

class ReportDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value,
  )
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason: string;
}

class ReviewDto {
  @IsIn(["dismissed", "hidden"])
  status: "dismissed" | "hidden";
}

@Controller()
@UseGuards(AuthGuard)
export class OperationsController {
  constructor(private readonly db: DataSource) {}

  @Get("notifications")
  async inbox(@CurrentUser() userId: string) {
    return this.db.query(
      `
      SELECT n.id, n."matchId", n.event, n.title, n."createdAt", n."readAt"
      FROM notifications n JOIN matches m ON m.id = n."matchId"
      WHERE n."userId" = $1 AND m.city = $2 AND m.sport = 'football'
      ORDER BY n."createdAt" DESC, n.id DESC LIMIT 50
    `,
      [userId, MARKET_CITY],
    );
  }

  @Patch("notifications/:id/read")
  @HttpCode(204)
  async read(
    @CurrentUser() userId: string,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    await this.db.query(
      `
      UPDATE notifications SET "readAt" = COALESCE("readAt", now()) WHERE id = $1 AND "userId" = $2
    `,
      [id, userId],
    );
  }

  @Post("matches/:id/report")
  @HttpCode(204)
  async report(
    @CurrentUser() userId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ReportDto,
  ) {
    const [report] = await this.db.query<{ id: string }[]>(
      `
      INSERT INTO match_reports ("userId", "matchId", reason)
      SELECT $1, id, $3 FROM matches WHERE id = $2 AND city = $4 AND sport = 'football' AND NOT hidden
      ON CONFLICT ("userId", "matchId") DO UPDATE SET reason = match_reports.reason RETURNING id
    `,
      [userId, id, dto.reason, MARKET_CITY],
    );
    if (!report) throw new NotFoundException("Không tìm thấy kèo.");
  }

  private async requireModerator(userId: string) {
    if (
      !(await this.db.manager.existsBy(User, { id: userId, moderator: true }))
    )
      throw new ForbiddenException("Bạn không có quyền quản trị.");
  }

  @Get("moderation/reports")
  async reports(@CurrentUser() userId: string) {
    await this.requireModerator(userId);
    return this.db.query(
      `
      SELECT r.id, r."matchId", r.reason, r."createdAt", m.title
      FROM match_reports r JOIN matches m ON m.id = r."matchId"
      WHERE r.status = 'pending' AND m.city = $1 AND m.sport = 'football' ORDER BY r."createdAt" LIMIT 50
    `,
      [MARKET_CITY],
    );
  }

  @Patch("moderation/reports/:id")
  @HttpCode(204)
  async review(
    @CurrentUser() userId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ReviewDto,
  ) {
    await this.requireModerator(userId);
    await this.db.transaction(async (manager) => {
      const [report] = await manager.query<{ matchId: string }[]>(
        `
        SELECT "matchId" FROM match_reports WHERE id = $1
      `,
        [id],
      );
      if (!report) throw new NotFoundException("Không tìm thấy báo cáo.");
      const match = await manager.findOne(Match, {
        where: { id: report.matchId, city: MARKET_CITY, sport: "football" },
        lock: { mode: "pessimistic_write" },
      });
      if (!match) throw new NotFoundException("Không tìm thấy kèo.");
      const reviewed = await manager.query<{ id: string }[]>(
        `
        WITH reviewed AS (
          UPDATE match_reports SET status = $2, "reviewedBy" = $3, "reviewedAt" = now()
          WHERE id = $1 AND status = 'pending' RETURNING id
        ) SELECT id FROM reviewed
      `,
        [id, dto.status, userId],
      );
      if (!reviewed.length)
        throw new ConflictException("Báo cáo đã được xử lý.");
      if (dto.status !== "hidden" || match.hidden) return;
      const affected = await manager.findBy(JoinRequest, [
        { matchId: match.id, status: "accepted" },
        { matchId: match.id, status: "pending" },
      ]);
      await manager.update(Match, match.id, {
        hidden: true,
        status: match.status === "open" ? "cancelled" : match.status,
      });
      await manager.update(
        JoinRequest,
        { matchId: match.id, status: "pending" },
        { status: "cancelled" },
      );
      await notifyMatch(manager, match, "moderated", [
        match.hostId,
        ...affected.map((request) => request.userId),
      ]);
    });
  }
}
