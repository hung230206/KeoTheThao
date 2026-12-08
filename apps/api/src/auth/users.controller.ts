import { Controller, Get, Param, ParseUUIDPipe } from "@nestjs/common";
import { AuthService } from "./auth.service";

@Controller("users")
export class UsersController {
  constructor(private readonly auth: AuthService) {}

  @Get(":id")
  publicProfile(@Param("id", ParseUUIDPipe) id: string) {
    return this.auth.publicProfile(id);
  }
}
