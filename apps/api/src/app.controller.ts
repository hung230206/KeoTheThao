import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { DataSource } from "typeorm";
import { AppService } from "./app.service";

// These tables are used directly by SQL and have no TypeORM entity.
const sqlTables = {
  auth_limits: ["key", "bucket", "count"],
  auth_sessions: ["id", "userId", "expiresAt"],
  notifications: [
    "id",
    "userId",
    "matchId",
    "event",
    "title",
    "createdAt",
    "readAt",
  ],
  match_reports: [
    "id",
    "userId",
    "matchId",
    "reason",
    "status",
    "createdAt",
    "reviewedBy",
    "reviewedAt",
  ],
  user_ratings: ["matchId", "reviewerId", "targetId", "score", "createdAt"],
};

@Controller()
export class AppController {
  private readonly readinessQuery: string;

  constructor(
    private readonly appService: AppService,
    private readonly db: DataSource,
  ) {
    const quote = (identifier: string) => db.driver.escape(identifier);
    const tables = db.entityMetadatas.map((entity) => ({
      table: entity.schema
        ? `${quote(entity.schema)}.${quote(entity.tableName)}`
        : quote(entity.tableName),
      columns: entity.columns.map((column) => column.databaseName),
    }));
    for (const [table, columns] of Object.entries(sqlTables))
      tables.push({ table: quote(table), columns });

    // PostgreSQL resolves every projected column without reading any rows.
    const fields = tables.map(
      ({ table, columns }) =>
        `(SELECT ROW(${columns.map(quote).join(", ")}) FROM ${table} LIMIT 0)`,
    );
    this.readinessQuery = `SELECT ${fields.join(", ")}`;
  }

  @Get("ready")
  async ready() {
    try {
      await this.db.query(this.readinessQuery);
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
