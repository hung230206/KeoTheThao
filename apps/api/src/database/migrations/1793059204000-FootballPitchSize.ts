import type { MigrationInterface, QueryRunner } from "typeorm";

export class FootballPitchSize1793059204000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`
      ALTER TABLE matches ADD COLUMN "pitchSize" smallint,
        ADD CONSTRAINT matches_pitch_size_check
          CHECK ("pitchSize" IS NULL OR (sport = 'football' AND "pitchSize" IN (5, 7)));
    `);
  }

  async down(db: QueryRunner) {
    await db.query('ALTER TABLE matches DROP COLUMN "pitchSize"');
  }
}
