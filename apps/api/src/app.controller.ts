import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { DataSource } from "typeorm";
import { AppService } from "./app.service";

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly db: DataSource,
  ) {}

  @Get("ready")
  async ready() {
    try {
      await this.db.query(`
        SELECT m."matchType", u."preferredPositions"
        FROM auth_limits, matches m, users u LIMIT 0
      `);
      return { status: "ready" };
    } catch {
      throw new ServiceUnavailableException("Database is not ready.");
    }
  }

  @Get("health")
  getHealth() {
    return this.appService.getHealth();
  }
}
