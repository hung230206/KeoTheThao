import type { MigrationInterface, QueryRunner } from "typeorm";

export class FootballPlatform1793059206000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`
      ALTER TABLE matches ADD COLUMN "matchType" varchar(20) NOT NULL DEFAULT 'teammate',
        ADD CONSTRAINT matches_match_type_check CHECK ("matchType" IN ('teammate','opponent'));
      ALTER TABLE users
        ADD COLUMN "avatarUrl" varchar(2048),
        ADD COLUMN age smallint,
        ADD COLUMN gender varchar(10),
        ADD COLUMN level varchar(20) NOT NULL DEFAULT 'all',
        ADD COLUMN "preferredPositions" text NOT NULL DEFAULT '';
    `);
  }

  async down(db: QueryRunner) {
    await db.query(`
      ALTER TABLE users DROP COLUMN "preferredPositions", DROP COLUMN level,
        DROP COLUMN gender, DROP COLUMN age, DROP COLUMN "avatarUrl";
      ALTER TABLE matches DROP COLUMN "matchType";
    `);
  }
}
