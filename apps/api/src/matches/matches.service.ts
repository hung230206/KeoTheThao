import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DataSource, EntityManager, In } from "typeorm";
import { MARKET_CITY } from "../domain/constants";
import { User } from "../domain/user.entity";
import { Match } from "../domain/match.entity";
import { JoinRequest } from "../domain/join-request.entity";
import { MatchPositionRequirement } from "../domain/match-position-requirement.entity";
import {
  EditMatchDto,
  HistoryMatchesDto,
  JoinDto,
  ListMatchesDto,
  MatchDto,
  OpponentRequestDto,
  RatingDto,
} from "../domain/dto";

import { notifyMatch } from "../operations/operations";
import { loadReputation } from "./reputation";

const footballMarket = { city: MARKET_CITY, sport: "football" } as const;

const PENDING_LIMIT = 3;

const escapeLike = (value: string) => value.replace(/[%_\\]/g, "\\$&");

const publicUser = (
  user: User,
  reputation: Awaited<ReturnType<typeof loadReputation>>,
) => ({
  id: user.id,
  name: user.name,
  city: user.city,
  sports: user.sports,
  reputation: reputation.get(user.id) ?? null,
});

const serializeOwnRequest = (request: JoinRequest, includeContact = false) => ({
  id: request.id,
  matchId: request.matchId,
  userId: request.userId,
  positionId: request.positionId,
  status: request.status,
  message: request.message,
  teamName: request.teamName,
  ...(includeContact ? { contactPhone: request.contactPhone ?? null } : {}),
  createdAt: request.createdAt,
  updatedAt: request.updatedAt,
});

@Injectable()
export class MatchesService {
  constructor(private readonly db: DataSource) {}

  private async cards(matches: Match[], manager = this.db.manager) {
    if (!matches.length) return [];
    const ids = matches.map((m) => m.id);
    const [positions, accepted] = await Promise.all([
      manager.find(MatchPositionRequirement, {
        where: { matchId: In(ids) },
        order: { name: "ASC" },
      }),
      manager.find(JoinRequest, {
        where: { matchId: In(ids), status: "accepted" },
        relations: { user: true },
        order: { createdAt: "ASC" },
      }),
    ]);
    const reputation = await loadReputation(manager, [
      ...matches.map((match) => match.hostId),
      ...accepted.map((request) => request.userId),
    ]);
    return matches.map((match) => {
      const members = accepted.filter((r) => r.matchId === match.id);
      const isOpponent = match.matchType === "opponent";
      const opponentStatus = isOpponent
        ? (match.opponentStatus ?? "looking")
        : null;
      const selected = isOpponent ? (members[0] ?? null) : null;
      const recruitmentCount = Math.max(0, match.capacity - 1);
      const acceptedCount = members.length;
      const playerCount = acceptedCount + 1;
      const spotsLeft = isOpponent
        ? opponentStatus === "looking"
          ? 1
          : 0
        : Math.max(0, recruitmentCount - acceptedCount);
      return {
        id: match.id,
        hostId: match.hostId,
        matchType: match.matchType,
        opponentStatus,
        selectedOpponent: selected
          ? {
              id: selected.user.id,
              name: selected.user.name,
              teamName: selected.teamName || selected.user.name,
              reputation: reputation.get(selected.userId) ?? null,
            }
          : null,
        title: match.title,
        sport: match.sport,
        pitchSize: match.pitchSize,
        level: match.level,
        city: match.city,
        district: match.district,
        venue: match.venue,
        address: match.address,
        startsAt: match.startsAt,
        durationMinutes: match.durationMinutes,
        capacity: match.capacity,
        recruitmentCount,
        acceptedCount,
        fee: match.fee,
        description: match.description,
        status: match.status,
        createdAt: match.createdAt,
        host: publicUser(match.host, reputation),
        playerCount,
        spotsLeft,
        positions: positions
          .filter((p) => p.matchId === match.id)
          .map((p) => ({
            id: p.id,
            name: p.name,
            quantity: p.quantity,
            filled: members.filter((r) => r.positionId === p.id).length,
          })),
        participants: [
          publicUser(match.host, reputation),
          ...members.map((r) => publicUser(r.user, reputation)),
        ],
      };
    });
  }
  async list(query: ListMatchesDto) {
    const qb = this.db
      .getRepository(Match)
      .createQueryBuilder("m")
      .leftJoinAndSelect("m.host", "host")
      .where("m.status = :status", { status: "open" })
      .andWhere("m.startsAt > :now", { now: new Date() })
      .andWhere("m.city = :city AND m.sport = :sport", footballMarket)
      .andWhere("m.matchType = :matchType", {
        matchType: query.matchType ?? "teammate",
      })
      .andWhere("m.hidden = false");
    if (query.pitchSize !== undefined)
      qb.andWhere("m.pitchSize = :pitchSize", { pitchSize: query.pitchSize });
    if (query.district)
      qb.andWhere("m.district ILIKE :district", {
        district: `%${escapeLike(query.district)}%`,
      });
    if (query.level) qb.andWhere("m.level = :level", { level: query.level });
    if (query.opponentStatus)
      qb.andWhere(
        `COALESCE(m."opponentStatus", 'looking') = :opponentStatus`,
        { opponentStatus: query.opponentStatus },
      );
    if (query.q)
      qb.andWhere(
        "(m.title ILIKE :q OR m.venue ILIKE :q OR m.district ILIKE :q OR m.address ILIKE :q)",
        { q: `%${escapeLike(query.q)}%` },
      );
    if (query.from) qb.andWhere("m.startsAt >= :from", { from: query.from });
    if (query.to) qb.andWhere("m.startsAt < :to", { to: query.to });
    if (query.available === "true")
      qb.andWhere(
        `((m."matchType" = 'opponent' AND COALESCE(m."opponentStatus", 'looking') = 'looking') OR (m."matchType" = 'teammate' AND m.capacity > 1 + (SELECT COUNT(*) FROM join_requests j WHERE j."matchId" = m.id AND j.status = 'accepted')))`,
      );
    const sort =
      query.sort === "newest"
        ? "m.createdAt"
        : query.sort === "fee"
          ? "m.fee"
          : "m.startsAt";
    const [matches, total] = await qb
      .orderBy(sort, query.sort === "newest" ? "DESC" : "ASC")
      .addOrderBy("m.id", "ASC")
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();
    return {
      items: await this.cards(matches),
      total,
      page: query.page,
      limit: query.limit,
    };
  }
  async detail(id: string) {
    const match = await this.db.manager.findOne(Match, {
      where: { id, ...footballMarket, hidden: false },
      relations: { host: true },
    });
    if (!match) throw new NotFoundException("Không tìm thấy kèo.");
    return (await this.cards([match]))[0];
  }
  async contact(id: string) {
    const match = await this.db
      .getRepository(Match)
      .createQueryBuilder("m")
      .addSelect("m.contactPhone")
      .leftJoinAndSelect("m.host", "host")
      .where("m.id = :id", { id })
      .andWhere("m.city = :city AND m.sport = :sport", footballMarket)
      .andWhere("m.hidden = false")
      .getOne();
    if (!match) throw new NotFoundException("Không tìm thấy kèo.");
    return {
      phoneNumber: match.contactPhone ?? match.host.phoneNumber ?? null,
    };
  }

  async ratings(id: string, reviewerId: string) {
    if (
      !(await this.db.manager.existsBy(Match, {
        id,
        ...footballMarket,
        hidden: false,
      }))
    )
      throw new NotFoundException("Không tìm thấy kèo.");
    return this.db.query<{ targetId: string; score: number }[]>(
      `
      SELECT "targetId", score FROM user_ratings
      WHERE "matchId" = $1 AND "reviewerId" = $2
    `,
      [id, reviewerId],
    );
  }

  async rate(id: string, reviewerId: string, dto: RatingDto) {
    if (reviewerId === dto.targetId)
      throw new BadRequestException("Bạn không thể tự đánh giá.");
    return this.db.transaction(async (manager) => {
      const match = await this.locked(manager, id);
      if (match.status !== "completed")
        throw new ConflictException("Chỉ đánh giá được khi kèo đã hoàn thành.");
      const accepted = await manager.findBy(JoinRequest, {
        matchId: id,
        status: "accepted",
      });
      const roster = new Set([
        match.hostId,
        ...accepted.map((request) => request.userId),
      ]);
      if (!roster.has(reviewerId) || !roster.has(dto.targetId))
        throw new ForbiddenException(
          "Chỉ những người cùng đội hình mới đánh giá được nhau.",
        );
      const [rating] = await manager.query<
        { targetId: string; score: number }[]
      >(
        `
        INSERT INTO user_ratings ("matchId", "reviewerId", "targetId", score)
        VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING "targetId", score
      `,
        [id, reviewerId, dto.targetId, dto.score],
      );
      if (!rating)
        throw new ConflictException("Bạn đã đánh giá người này trong kèo.");
      return rating;
    });
  }

  private future(startsAt: string) {
    if (new Date(startsAt).getTime() <= Date.now())
      throw new BadRequestException("Thời gian bắt đầu phải ở tương lai.");
  }
  private assertOpen(match: Match) {
    if (match.status !== "open" || match.startsAt.getTime() <= Date.now())
      throw new ConflictException("Kèo đã đóng hoặc đã bắt đầu.");
  }
  private assertTeammate(match: Match) {
    if (match.matchType !== "teammate")
      throw new BadRequestException(
        "Kèo tìm đối thủ không dùng luồng xin tham gia cá nhân.",
      );
  }
  private assertOpponent(match: Match) {
    if (match.matchType !== "opponent")
      throw new BadRequestException(
        "Kèo tìm đồng đội không dùng luồng yêu cầu đối thủ.",
      );
  }
  private async locked(manager: EntityManager, id: string) {
    const match = await manager.findOne(Match, {
      where: { id, ...footballMarket, hidden: false },
      lock: { mode: "pessimistic_write" },
    });
    if (!match) throw new NotFoundException("Không tìm thấy kèo.");
    return match;
  }
  private owner(match: Match, userId: string) {
    if (match.hostId !== userId)
      throw new ForbiddenException("Chỉ chủ kèo được thực hiện thao tác này.");
  }
  async create(userId: string, dto: MatchDto) {
    this.future(dto.startsAt);
    const matchType = dto.matchType ?? "teammate";
    if (dto.pitchSize === undefined)
      throw new BadRequestException("Chọn sân bóng đá 5 hoặc 7 người.");
    const positions = dto.positions ?? [];
    let capacity: number;
    if (matchType === "opponent") {
      if (positions.length > 0)
        throw new BadRequestException(
          "Kèo tìm đối thủ không dùng danh sách tuyển vị trí.",
        );
      if (
        dto.recruitmentCount !== undefined &&
        dto.capacity !== undefined &&
        dto.capacity !== dto.recruitmentCount + 1
      )
        throw new BadRequestException(
          "Số người tuyển thêm không khớp với tổng số người.",
        );
      capacity =
        dto.recruitmentCount !== undefined
          ? dto.recruitmentCount + 1
          : (dto.capacity ?? (dto.pitchSize === 7 ? 14 : 10));
    } else {
      if (dto.recruitmentCount === undefined && dto.capacity === undefined)
        throw new BadRequestException(
          "Vui lòng nhập số người muốn tuyển thêm.",
        );
      if (
        dto.recruitmentCount !== undefined &&
        dto.capacity !== undefined &&
        dto.capacity !== dto.recruitmentCount + 1
      )
        throw new BadRequestException(
          "Số người tuyển thêm không khớp với tổng số người.",
        );
      const recruitmentCount = dto.recruitmentCount ?? dto.capacity! - 1;
      capacity = recruitmentCount + 1;
      if (positions.reduce((sum, p) => sum + p.quantity, 0) > recruitmentCount)
        throw new BadRequestException(
          "Tổng số vị trí tuyển không được vượt quá số người cần tuyển thêm.",
        );
      if (
        new Set(positions.map((p) => p.name.toLocaleLowerCase("vi"))).size !==
        positions.length
      )
        throw new BadRequestException("Tên vị trí không được trùng nhau.");
    }
    const id = await this.db.transaction(async (manager) => {
      const match = await manager.save(
        Match,
        manager.create(Match, {
          matchType,
          opponentStatus: matchType === "opponent" ? "looking" : null,
          title: dto.title,
          ...footballMarket,
          pitchSize: dto.pitchSize,
          level: dto.level ?? "all",
          district: dto.district,
          venue: dto.venue,
          address: dto.address,
          startsAt: new Date(dto.startsAt),
          durationMinutes: dto.durationMinutes,
          capacity,
          fee: dto.fee ?? 0,
          description: dto.description ?? "",
          contactPhone: dto.contactPhone,
          hostId: userId,
        }),
      );
      if (positions.length)
        await manager.save(
          MatchPositionRequirement,
          positions.map((p) =>
            manager.create(MatchPositionRequirement, {
              ...p,
              matchId: match.id,
            }),
          ),
        );
      return match.id;
    });
    return this.detail(id);
  }
  async edit(id: string, userId: string, dto: EditMatchDto) {
    this.future(dto.startsAt);
    await this.db.transaction(async (manager) => {
      const match = await this.locked(manager, id);
      this.owner(match, userId);
      this.assertOpen(match);
      const startsAt = new Date(dto.startsAt);
      const updates: Partial<Match> = {
        title: dto.title,
        level: dto.level,
        district: dto.district,
        venue: dto.venue,
        address: dto.address,
        startsAt,
        durationMinutes: dto.durationMinutes,
      };
      if (dto.pitchSize !== undefined) updates.pitchSize = dto.pitchSize;
      if (dto.fee !== undefined) updates.fee = dto.fee;
      if (dto.description !== undefined) updates.description = dto.description;
      if (dto.contactPhone !== undefined)
        updates.contactPhone = dto.contactPhone;
      await manager.update(Match, id, updates);
      if (match.startsAt.getTime() !== startsAt.getTime()) {
        const affected = await manager.findBy(JoinRequest, [
          { matchId: id, status: "pending" },
          { matchId: id, status: "accepted" },
        ]);
        await notifyMatch(
          manager,
          { ...match, title: dto.title },
          "rescheduled",
          affected.map((request) => request.userId),
        );
      }
    });
    return this.detail(id);
  }
  async status(id: string, userId: string, status: "completed" | "cancelled") {
    await this.db.transaction(async (manager) => {
      const match = await this.locked(manager, id);
      this.owner(match, userId);
      if (match.status !== "open")
        throw new ConflictException("Kèo đã được đóng.");
      if (status === "completed" && match.startsAt.getTime() > Date.now())
        throw new BadRequestException("Chỉ hoàn thành kèo sau giờ bắt đầu.");
      if (status === "cancelled") {
        const affected = await manager.findBy(JoinRequest, [
          { matchId: id, status: "pending" },
          { matchId: id, status: "accepted" },
        ]);
        await notifyMatch(
          manager,
          match,
          "cancelled",
          affected.map((request) => request.userId),
        );
      }
      await manager.update(Match, id, { status });
      await manager.update(
        JoinRequest,
        { matchId: id, status: "pending" },
        { status: "cancelled" },
      );
    });
    return this.detail(id);
  }
  private async checkSpace(
    manager: EntityManager,
    match: Match,
    positionId: string | null,
    approving = false,
  ) {
    const recruitmentCount = match.capacity - 1;
    const accepted = await manager.findBy(JoinRequest, {
      matchId: match.id,
      status: "accepted",
    });
    if (accepted.length >= recruitmentCount)
      throw new ConflictException("Kèo đã đủ người.");
    if (positionId) {
      const position = await manager.findOneBy(MatchPositionRequirement, {
        id: positionId,
        matchId: match.id,
      });
      if (!position)
        throw new BadRequestException("Vị trí không thuộc kèo này.");
      if (
        accepted.filter((r) => r.positionId === positionId).length >=
        position.quantity
      )
        throw new ConflictException("Vị trí này đã đủ người.");
    }
    // Unspecified positions may only occupy the unallocated portion of the recruitment slots.
    if (!positionId && approving) {
      const positions = await manager.findBy(MatchPositionRequirement, {
        matchId: match.id,
      });
      const generalSlots =
        recruitmentCount - positions.reduce((sum, p) => sum + p.quantity, 0);
      if (accepted.filter((r) => !r.positionId).length >= generalSlots)
        throw new ConflictException(
          "Các suất còn lại dành cho vị trí đang tuyển.",
        );
    }
  }
  async join(id: string, userId: string, dto: JoinDto) {
    return this.db.transaction(async (manager) => {
      // Serialize submissions by this user, including requests to different matches.
      await manager.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
        ["join-request:" + userId],
      );
      const match = await this.locked(manager, id);
      this.assertTeammate(match);
      this.assertOpen(match);
      if (match.hostId === userId)
        throw new BadRequestException(
          "Bạn là chủ kèo và đã có trong đội hình.",
        );
      await this.checkSpace(manager, match, dto.positionId ?? null, true);
      const existing = await manager.findOneBy(JoinRequest, {
        matchId: id,
        userId,
      });
      if (existing && ["pending", "accepted"].includes(existing.status))
        throw new ConflictException("Bạn đã gửi yêu cầu hoặc đã tham gia kèo.");
      if (
        (await manager.countBy(JoinRequest, {
          userId,
          status: "pending",
          match: { ...footballMarket, matchType: "teammate" },
        })) >= PENDING_LIMIT
      )
        throw new ConflictException(
          "Bạn đã có 3 yêu cầu chờ duyệt. Hãy chờ phản hồi hoặc rút một yêu cầu.",
        );
      const request = await manager.save(
        JoinRequest,
        manager.create(JoinRequest, {
          ...(existing ?? {}),
          matchId: id,
          userId,
          positionId: dto.positionId ?? null,
          message: dto.message ?? "",
          teamName: "",
          contactPhone: dto.contactPhone,
          status: "pending",
        }),
      );
      return serializeOwnRequest(request, true);
    });
  }
  async withdraw(id: string, userId: string) {
    return this.db.transaction(async (manager) => {
      const match = await manager.findOne(Match, {
        where: { id, ...footballMarket },
        lock: { mode: "pessimistic_write" },
      });
      if (!match) throw new NotFoundException("Không tìm thấy kèo.");
      this.assertTeammate(match);
      const request = await manager.findOneBy(JoinRequest, {
        matchId: id,
        userId,
      });
      if (match.hidden && request?.status !== "pending")
        throw new NotFoundException("Không tìm thấy kèo.");
      if (!request || !["pending", "accepted"].includes(request.status))
        throw new ConflictException(
          "Không có yêu cầu hay suất tham gia để hủy.",
        );
      if (request.status === "accepted") this.assertOpen(match);
      request.status = "cancelled";
      const saved = await manager.save(request);
      return serializeOwnRequest(saved, false);
    });
  }
  async ownRequest(id: string, userId: string) {
    const match = await this.db.manager.findOneBy(Match, {
      id,
      ...footballMarket,
      hidden: false,
    });
    if (!match) throw new NotFoundException("Không tìm thấy kèo.");
    this.assertTeammate(match);
    const request = await this.db
      .getRepository(JoinRequest)
      .createQueryBuilder("r")
      .addSelect("r.contactPhone")
      .leftJoinAndSelect("r.position", "position")
      .where("r.matchId = :id", { id })
      .andWhere("r.userId = :userId", { userId })
      .getOne();
    if (!request)
      throw new NotFoundException("Bạn chưa gửi yêu cầu cho kèo này.");
    return {
      ...serializeOwnRequest(request, true),
      position: request.position
        ? { id: request.position.id, name: request.position.name }
        : null,
    };
  }
  async requests(id: string, userId: string) {
    const match = await this.db.manager.findOneBy(Match, {
      id,
      ...footballMarket,
      hidden: false,
    });
    if (!match) throw new NotFoundException("Không tìm thấy kèo.");
    this.owner(match, userId);
    this.assertTeammate(match);
    const requests = await this.db
      .getRepository(JoinRequest)
      .createQueryBuilder("r")
      .addSelect("r.contactPhone")
      .leftJoinAndSelect("r.user", "user")
      .leftJoinAndSelect("r.position", "position")
      .where("r.matchId = :id", { id })
      .orderBy("r.createdAt", "ASC")
      .getMany();
    const reputation = await loadReputation(
      this.db.manager,
      requests.map((request) => request.userId),
    );
    return requests.map((r) => ({
      ...serializeOwnRequest(r, true),
      user: publicUser(r.user, reputation),
      position: r.position
        ? { id: r.position.id, name: r.position.name }
        : null,
    }));
  }
  async decide(
    id: string,
    requestId: string,
    userId: string,
    status: "accepted" | "rejected",
  ) {
    return this.db.transaction(async (manager) => {
      const match = await this.locked(manager, id);
      this.owner(match, userId);
      this.assertTeammate(match);
      this.assertOpen(match);
      const request = await manager.findOneBy(JoinRequest, {
        id: requestId,
        matchId: id,
      });
      if (!request) throw new NotFoundException("Không tìm thấy yêu cầu.");
      if (request.status !== "pending")
        throw new ConflictException("Yêu cầu đã được xử lý.");
      if (status === "accepted")
        await this.checkSpace(manager, match, request.positionId, true);
      request.status = status;
      await notifyMatch(manager, match, status, [request.userId]);
      const saved = await manager.save(request);
      return serializeOwnRequest(saved, false);
    });
  }
  async requestOpponent(id: string, userId: string, dto: OpponentRequestDto) {
    return this.db.transaction(async (manager) => {
      const match = await this.locked(manager, id);
      this.assertOpponent(match);
      this.assertOpen(match);
      if (match.hostId === userId)
        throw new BadRequestException(
          "Bạn là chủ kèo và không thể tự gửi yêu cầu đấu.",
        );
      if ((match.opponentStatus ?? "looking") !== "looking")
        throw new ConflictException("Kèo này đã chọn đối thủ.");
      const existing = await manager.findOneBy(JoinRequest, {
        matchId: id,
        userId,
      });
      if (existing && ["pending", "accepted"].includes(existing.status))
        throw new ConflictException(
          "Đội của bạn đã gửi yêu cầu hoặc đã được chọn đấu kèo này.",
        );
      const request = await manager.save(
        JoinRequest,
        manager.create(JoinRequest, {
          ...(existing ?? {}),
          matchId: id,
          userId,
          positionId: null,
          teamName: dto.teamName ?? "",
          contactPhone: dto.contactPhone ?? null,
          message: dto.message ?? "",
          status: "pending",
        }),
      );
      return serializeOwnRequest(request, true);
    });
  }
  async ownOpponentRequest(id: string, userId: string) {
    const match = await this.db.manager.findOneBy(Match, {
      id,
      ...footballMarket,
      hidden: false,
    });
    if (!match) throw new NotFoundException("Không tìm thấy kèo.");
    this.assertOpponent(match);
    const request = await this.db
      .getRepository(JoinRequest)
      .createQueryBuilder("r")
      .addSelect("r.contactPhone")
      .where("r.matchId = :id", { id })
      .andWhere("r.userId = :userId", { userId })
      .getOne();
    if (!request)
      throw new NotFoundException("Bạn chưa gửi yêu cầu đấu cho kèo này.");
    return serializeOwnRequest(request, true);
  }
  async withdrawOpponent(id: string, userId: string) {
    return this.db.transaction(async (manager) => {
      const match = await manager.findOne(Match, {
        where: { id, ...footballMarket },
        lock: { mode: "pessimistic_write" },
      });
      if (!match) throw new NotFoundException("Không tìm thấy kèo.");
      this.assertOpponent(match);
      const request = await manager.findOneBy(JoinRequest, {
        matchId: id,
        userId,
      });
      if (match.hidden && request?.status !== "pending")
        throw new NotFoundException("Không tìm thấy kèo.");
      if (!request || !["pending", "accepted"].includes(request.status))
        throw new ConflictException("Không có yêu cầu đấu để rút.");
      if (request.status === "accepted")
        throw new ConflictException(
          "Đội của bạn đã được chọn làm đối thủ. Hãy liên hệ chủ kèo nếu cần thay đổi.",
        );
      request.status = "cancelled";
      const saved = await manager.save(request);
      return serializeOwnRequest(saved, false);
    });
  }
  async opponentRequests(id: string, userId: string) {
    const match = await this.db.manager.findOneBy(Match, {
      id,
      ...footballMarket,
      hidden: false,
    });
    if (!match) throw new NotFoundException("Không tìm thấy kèo.");
    this.owner(match, userId);
    this.assertOpponent(match);
    const requests = await this.db
      .getRepository(JoinRequest)
      .createQueryBuilder("r")
      .addSelect("r.contactPhone")
      .leftJoinAndSelect("r.user", "user")
      .where("r.matchId = :id", { id })
      .orderBy("r.createdAt", "ASC")
      .getMany();
    const reputation = await loadReputation(
      this.db.manager,
      requests.map((request) => request.userId),
    );
    return requests.map((r) => ({
      ...serializeOwnRequest(r, true),
      user: publicUser(r.user, reputation),
      position: null,
    }));
  }
  async decideOpponent(
    id: string,
    requestId: string,
    userId: string,
    status: "accepted" | "rejected",
  ) {
    return this.db.transaction(async (manager) => {
      const match = await this.locked(manager, id);
      this.owner(match, userId);
      this.assertOpponent(match);
      this.assertOpen(match);
      if ((match.opponentStatus ?? "looking") !== "looking")
        throw new ConflictException("Kèo này đã chọn đối thủ.");
      const request = await manager.findOneBy(JoinRequest, {
        id: requestId,
        matchId: id,
      });
      if (!request) throw new NotFoundException("Không tìm thấy yêu cầu.");
      if (request.status !== "pending")
        throw new ConflictException("Yêu cầu đã được xử lý.");
      request.status = status;
      const saved = await manager.save(request);
      if (status === "accepted") {
        await manager.update(Match, id, { opponentStatus: "matched" });
        const others = await manager.findBy(JoinRequest, {
          matchId: id,
          status: "pending",
        });
        const otherIds = others
          .filter((item) => item.id !== request.id)
          .map((item) => item.id);
        const otherUserIds = others
          .filter((item) => item.id !== request.id)
          .map((item) => item.userId);
        if (otherIds.length) {
          await manager.update(
            JoinRequest,
            { id: In(otherIds) },
            { status: "rejected" },
          );
          await notifyMatch(manager, match, "rejected", otherUserIds);
        }
      }
      await notifyMatch(manager, match, status, [request.userId]);
      return serializeOwnRequest(saved, false);
    });
  }
  async mine(userId: string) {
    const visibleMatches = { ...footballMarket, hidden: false };
    const [hosted, requests] = await Promise.all([
      this.db.manager.find(Match, {
        where: { hostId: userId, ...visibleMatches },
        relations: { host: true },
        order: { startsAt: "DESC" },
      }),
      this.db.manager.find(JoinRequest, {
        where: { userId, match: visibleMatches },
        relations: { match: { host: true }, position: true },
        order: { updatedAt: "DESC" },
      }),
    ]);
    const hostedCards = await this.cards(hosted);
    const joinedCards = await this.cards(requests.map((r) => r.match));
    const pending = hosted.length
      ? await this.db.manager.findBy(JoinRequest, {
          matchId: In(hosted.map((m) => m.id)),
          status: "pending",
        })
      : [];
    const hostedWithMeta = hostedCards.map((m) => ({
      ...m,
      pendingCount: pending.filter((r) => r.matchId === m.id).length,
    }));
    return {
      hosted: hostedWithMeta,
      requests: requests.map((r, index) => ({
        id: r.id,
        status: r.status,
        message: r.message,
        teamName: r.teamName,
        positionId: r.positionId,
        position: r.position?.name ?? null,
        match: joinedCards[index],
      })),
      opponents: hostedWithMeta.filter(
        (m) => m.matchType === "opponent" && m.opponentStatus === "matched",
      ),
    };
  }
  async history(userId: string, query: HistoryMatchesDto) {
    const now = new Date();
    const qb = this.db
      .getRepository(Match)
      .createQueryBuilder("m")
      .leftJoinAndSelect("m.host", "host")
      .where("m.city = :city AND m.sport = :sport", footballMarket)
      .andWhere("m.hidden = false")
      .andWhere(
        `(m.status IN ('cancelled', 'completed') OR (m."startsAt" + make_interval(mins => m."durationMinutes")) <= :now)`,
        { now },
      )
      .andWhere(
        `(m."hostId" = :userId OR EXISTS (SELECT 1 FROM join_requests jr WHERE jr."matchId" = m.id AND jr."userId" = :userId AND jr.status = 'accepted'))`,
        { userId },
      );
    const [matches, total] = await qb
      .orderBy("m.startsAt", "DESC")
      .addOrderBy("m.id", "DESC")
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();
    const cards = await this.cards(matches);
    return {
      items: cards.map((card) => ({
        ...card,
        myRole:
          card.hostId === userId
            ? ("host" as const)
            : card.matchType === "opponent"
              ? ("opponent" as const)
              : ("player" as const),
      })),
      total,
      page: query.page,
      limit: query.limit,
    };
  }
}
