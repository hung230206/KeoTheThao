import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import {
  LoginDto,
  PhoneDto,
  ProfileDto,
  RegisterDto,
  ResetPasswordDto,
} from "../domain/dto";
import { AuthGuard, CurrentUser } from "./auth";
import { AuthService } from "./auth.service";

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
});

@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly guard: AuthGuard,
  ) {}
  @Post("code")
  @HttpCode(200)
  sendCode(@Body() dto: PhoneDto) {
    return this.auth.sendCode(dto.phoneNumber);
  }

  @Post("reset")
  @HttpCode(200)
  reset(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }
  @Post("register")
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const session = await this.auth.register(dto);
    response.cookie("kt_session", session.token, {
      ...cookieOptions(),
      maxAge: 86400000,
    });
    return session.user;
  }
  @Post("login")
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const session = await this.auth.login(dto);
    response.cookie("kt_session", session.token, {
      ...cookieOptions(),
      maxAge: 86400000,
    });
    return session.user;
  }
  @Post("logout")
  @HttpCode(200)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.logout((await this.guard.identity(request))?.jti);
    response.clearCookie("kt_session", cookieOptions());
    return { message: "Đã đăng xuất." };
  }
  @Get("me")
  @UseGuards(AuthGuard)
  me(@CurrentUser() id: string) {
    return this.auth.me(id);
  }
  @Patch("me")
  @UseGuards(AuthGuard)
  profile(@CurrentUser() id: string, @Body() dto: ProfileDto) {
    return this.auth.profile(id, dto);
  }
}
