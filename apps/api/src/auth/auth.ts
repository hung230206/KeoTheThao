import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import type { Request } from "express";
import { DataSource } from "typeorm";

export interface AuthRequest extends Request {
  userId: string;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthRequest>().userId,
);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly db: DataSource,
  ) {}

  async identity(request: Request) {
    const cookie = request.headers.cookie
      ?.split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith("kt_session="))
      ?.slice("kt_session=".length);
    const bearer = request.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    try {
      const { sub, jti } = await this.jwt.verifyAsync<{
        sub: string;
        jti: string;
      }>(bearer ?? cookie ?? "", { algorithms: ["HS256"] });
      if (typeof sub === "string" && typeof jti === "string")
        return { sub, jti };
    } catch {
      return undefined;
    }
  }

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const identity = await this.identity(request);
    if (identity) {
      const [session] = await this.db.query<{ userId: string }[]>(
        `
        SELECT "userId" FROM auth_sessions
        WHERE id = $1 AND "userId" = $2 AND "expiresAt" > now()
      `,
        [identity.jti, identity.sub],
      );
      if (session) {
        request.userId = session.userId;
        return true;
      }
    }
    throw new UnauthorizedException("Vui lòng đăng nhập để tiếp tục.");
  }
}
