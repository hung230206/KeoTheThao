import type { MigrationInterface, QueryRunner } from "typeorm";

export class OpponentMatches1793059206000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`
      ALTER TABLE matches
        ADD COLUMN "matchType" character varying(20) NOT NULL DEFAULT 'teammate',
        ADD COLUMN "opponentStatus" character varying(20),
        ADD COLUMN "contactPhone" character varying(20),
        ADD CONSTRAINT matches_match_type_check
          CHECK ("matchType" IN ('teammate','opponent')),
        ADD CONSTRAINT matches_opponent_status_check
          CHECK (
            ("matchType" = 'teammate' AND "opponentStatus" IS NULL)
            OR ("matchType" = 'opponent' AND "opponentStatus" IN ('looking','matched'))
          );
      CREATE INDEX matches_type_status_starts_at
        ON matches ("matchType", status, "startsAt");
      ALTER TABLE join_requests
        ADD COLUMN "teamName" character varying(80) NOT NULL DEFAULT '',
        ADD COLUMN "contactPhone" character varying(20);
    `);
  }

  async down(db: QueryRunner) {
    await db.query(`
      ALTER TABLE join_requests
        DROP COLUMN "contactPhone",
        DROP COLUMN "teamName";
      DROP INDEX matches_type_status_starts_at;
      ALTER TABLE matches
        DROP CONSTRAINT matches_opponent_status_check,
        DROP CONSTRAINT matches_match_type_check,
        DROP COLUMN "contactPhone",
        DROP COLUMN "opponentStatus",
        DROP COLUMN "matchType";
    `);
  }
}
