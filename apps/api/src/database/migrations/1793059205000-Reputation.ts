import type { MigrationInterface, QueryRunner } from "typeorm";

export class Reputation1793059205000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`
      CREATE TABLE user_ratings (
        "matchId" uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        "reviewerId" uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        "targetId" uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        score smallint NOT NULL CHECK (score BETWEEN 1 AND 5),
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY ("matchId", "reviewerId", "targetId"),
        CHECK ("reviewerId" <> "targetId")
      );
      CREATE INDEX user_ratings_target ON user_ratings ("targetId");
      CREATE INDEX requests_pending_user ON join_requests ("userId") WHERE status = 'pending';
    `);
  }

  async down(db: QueryRunner) {
    await db.query("DROP INDEX requests_pending_user; DROP TABLE user_ratings");
  }
}
