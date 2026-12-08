import type { MigrationInterface, QueryRunner } from "typeorm";

export class TeammateContracts1793059206000 implements MigrationInterface {
  async up(db: QueryRunner) {
    // The original football-platform preview may already have the shared match type.
    await db.query(`
      ALTER TABLE matches
        ADD COLUMN IF NOT EXISTS "matchType" varchar(20) NOT NULL DEFAULT 'teammate',
        ADD COLUMN "contactPhone" varchar(12);
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'matches_match_type_check' AND conrelid = 'matches'::regclass
        ) THEN
          ALTER TABLE matches ADD CONSTRAINT matches_match_type_check
            CHECK ("matchType" IN ('teammate','opponent'));
        END IF;
      END $$;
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
