import type { MigrationInterface, QueryRunner } from "typeorm";

export class Operations1793059203000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`
      ALTER TABLE matches ADD COLUMN hidden boolean NOT NULL DEFAULT false;
      CREATE TABLE notifications (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "userId" uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        "matchId" uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        event varchar(24) NOT NULL,
        title varchar(120) NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "readAt" timestamptz
      );
      CREATE INDEX notifications_inbox ON notifications("userId", "createdAt" DESC);
      CREATE TABLE match_reports (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "userId" uuid NOT NULL REFERENCES users(id),
        "matchId" uuid NOT NULL REFERENCES matches(id),
        reason varchar(500) NOT NULL,
        status varchar(12) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'dismissed', 'hidden')),
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "reviewedBy" uuid REFERENCES users(id),
        "reviewedAt" timestamptz,
        UNIQUE ("userId", "matchId")
      );
      CREATE INDEX match_reports_queue ON match_reports(status, "createdAt");
      CREATE TABLE auth_limits (
        key text NOT NULL,
        bucket bigint NOT NULL,
        count integer NOT NULL,
        PRIMARY KEY (key, bucket)
      );
      CREATE INDEX auth_limits_bucket ON auth_limits(bucket);
    `);
  }
  async down(db: QueryRunner) {
    await db.query(`
      DROP TABLE auth_limits, match_reports, notifications;
      ALTER TABLE matches DROP COLUMN hidden;
    `);
  }
}
