import type { MigrationInterface, QueryRunner } from "typeorm";

export class OpponentMatches1793059207000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`
      ALTER TABLE matches
        ADD COLUMN "opponentStatus" character varying(20),
        ADD CONSTRAINT matches_opponent_status_check
          CHECK (
            "opponentStatus" IS NULL
            OR ("matchType" = 'opponent' AND "opponentStatus" IN ('looking','matched'))
          );
      UPDATE matches SET "opponentStatus" = 'looking'
        WHERE "matchType" = 'opponent' AND "opponentStatus" IS NULL;
      ALTER TABLE join_requests
        ADD COLUMN "teamName" character varying(80) NOT NULL DEFAULT '';
    `);
  }

  async down(db: QueryRunner) {
    await db.query(`
      ALTER TABLE join_requests
        DROP COLUMN "teamName";
      ALTER TABLE matches
        DROP CONSTRAINT matches_opponent_status_check,
        DROP COLUMN "opponentStatus";
    `);
  }
}
