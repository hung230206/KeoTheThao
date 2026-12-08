import type { MigrationInterface, QueryRunner } from "typeorm";

export class TeammateContracts1793059206000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`
      ALTER TABLE matches
        ADD COLUMN "matchType" varchar(20) NOT NULL DEFAULT 'teammate',
        ADD CONSTRAINT matches_match_type_check
          CHECK ("matchType" IN ('teammate','opponent')),
        ADD COLUMN "contactPhone" varchar(12);
      CREATE INDEX matches_teammate_discovery
        ON matches ("matchType", sport, status, "startsAt");
      ALTER TABLE join_requests
        ADD COLUMN "contactPhone" varchar(12);
    `);
  }

  async down(db: QueryRunner) {
    await db.query(`
      DROP INDEX matches_teammate_discovery;
      ALTER TABLE matches DROP COLUMN "contactPhone", DROP COLUMN "matchType";
      ALTER TABLE join_requests DROP COLUMN "contactPhone";
    `);
  }
}
