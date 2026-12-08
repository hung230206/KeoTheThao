import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { JwtService } from "@nestjs/jwt";
import { DataSource, QueryFailedError, Repository } from "typeorm";
import { User } from "../domain/user.entity";
import {
  LoginDto,
  ProfileDto,
  RegisterDto,
  ResetPasswordDto,
} from "../domain/dto";
import { hashPassword, verifyPassword } from "./password";
import { PhoneVerification } from "./phone-verification";

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly db: DataSource,
    private readonly jwt: JwtService,
    private readonly verification: PhoneVerification,
  ) {}

  async sendCode(phoneNumber: string) {
    await this.verification.send(phoneNumber);
    return { message: "Mã xác thực đã được gửi." };
  }

  private async verifyCode(phoneNumber: string, code: string) {
    if (!(await this.verification.check(phoneNumber, code)))
      throw new BadRequestException("Mã xác thực sai hoặc đã hết hạn.");
  }

  async register(dto: RegisterDto) {
    const { code, password, ...profile } = dto;
    await this.verifyCode(dto.phoneNumber, code);
    const user = this.users.create({
      ...profile,
      passwordHash: await hashPassword(password),
      sports: [],
    });
    try {
      await this.users.save(user);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === "23505"
      )
        throw new ConflictException("Số điện thoại này đã được đăng ký.");
      throw error;
    }
    return this.session(user);
  }

  async login(dto: LoginDto) {
    const user = await this.users
      .createQueryBuilder("user")
      .addSelect("user.passwordHash")
      .where("user.phoneNumber = :phoneNumber", {
        phoneNumber: dto.phoneNumber,
      })
      .getOne();
    const valid = user
      ? await verifyPassword(dto.password, user.passwordHash)
      : (await hashPassword(dto.password), false);
    if (!user || !valid)
      throw new UnauthorizedException(
        "Số điện thoại hoặc mật khẩu không đúng.",
      );
    return this.session(user);
  }

  private async session(user: User) {
    const id = await this.db.transaction(async (manager) => {
      const current = await manager.findOne(User, {
        select: { id: true, passwordHash: true },
        where: { id: user.id },
        lock: { mode: "pessimistic_write" },
      });
      if (!current || current.passwordHash !== user.passwordHash)
        throw new UnauthorizedException("Vui lòng đăng nhập lại.");
      await manager.query(
        'DELETE FROM auth_sessions WHERE "expiresAt" <= now()',
      );
      const [session] = await manager.query<{ id: string }[]>(
        `
        INSERT INTO auth_sessions ("userId", "expiresAt")
        VALUES ($1, now() + interval '1 day') RETURNING id
      `,
        [user.id],
      );
      return session.id;
    });
    return {
      token: await this.jwt.signAsync({ sub: user.id, jti: id }),
      user: this.safe(user),
    };
  }

  async logout(sessionId?: string) {
    if (sessionId)
      await this.db.query("DELETE FROM auth_sessions WHERE id = $1", [
        sessionId,
      ]);
  }

  async resetPassword(dto: ResetPasswordDto) {
    await this.verifyCode(dto.phoneNumber, dto.code);
    const passwordHash = await hashPassword(dto.password);
    await this.db.transaction(async (manager) => {
      const user = await manager.findOne(User, {
        where: { phoneNumber: dto.phoneNumber },
        lock: { mode: "pessimistic_write" },
      });
      if (!user)
        throw new BadRequestException("Số điện thoại chưa có tài khoản.");
      await manager.update(User, user.id, { passwordHash });
      await manager.query('DELETE FROM auth_sessions WHERE "userId" = $1', [
        user.id,
      ]);
    });
    return { message: "Đã đổi mật khẩu. Vui lòng đăng nhập lại." };
  }

  private publicFields(user: User) {
    return {
      id: user.id,
      name: user.name,
      avatarUrl: user.avatarUrl,
      age: user.age,
      gender: user.gender,
      level: user.level,
      preferredPositions: user.preferredPositions,
    };
  }

  private safe(user: User) {
    return {
      ...this.publicFields(user),
      phoneNumber: user.phoneNumber,
      city: user.city,
      bio: user.bio,
      sports: user.sports,
      moderator: user.moderator,
      createdAt: user.createdAt,
    };
  }

  async publicProfile(id: string) {
    const user = await this.users.findOneBy({ id });
    if (!user) throw new NotFoundException("Không tìm thấy hồ sơ.");
    return this.publicFields(user);
  }

  async me(id: string) {
    const user = await this.users.findOneBy({ id });
    if (!user) throw new NotFoundException("Tài khoản không còn tồn tại.");
    return this.safe(user);
  }

  async profile(id: string, dto: ProfileDto) {
    if (!(await this.users.update(id, dto)).affected)
      throw new NotFoundException("Tài khoản không còn tồn tại.");
    return this.me(id);
  }
}
