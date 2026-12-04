import type { MigrationInterface, QueryRunner } from "typeorm";

export class CanThoAccounts1793059202000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`
      ALTER TABLE users ALTER COLUMN email DROP NOT NULL,
        ALTER COLUMN city SET DEFAULT 'Cần Thơ',
        ADD COLUMN "phoneNumber" varchar(12),
        ADD COLUMN moderator boolean NOT NULL DEFAULT false,
        ADD CONSTRAINT users_phone_number_key UNIQUE ("phoneNumber");
      ALTER TABLE users ALTER COLUMN id SET DEFAULT gen_random_uuid();
      ALTER TABLE matches ALTER COLUMN id SET DEFAULT gen_random_uuid();
      ALTER TABLE match_positions ALTER COLUMN id SET DEFAULT gen_random_uuid();
      ALTER TABLE join_requests ALTER COLUMN id SET DEFAULT gen_random_uuid();
      CREATE TABLE auth_sessions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "userId" uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        "expiresAt" timestamptz NOT NULL
      );
      CREATE INDEX auth_sessions_user ON auth_sessions("userId");
      CREATE INDEX auth_sessions_expiry ON auth_sessions("expiresAt");
    `);
  }
  async down(db: QueryRunner) {
    await db.query(`
      ALTER TABLE users ALTER COLUMN email SET NOT NULL,
        ALTER COLUMN city SET DEFAULT 'TP. Hồ Chí Minh',
        DROP COLUMN "phoneNumber", DROP COLUMN moderator;
      DROP TABLE auth_sessions;
    `);
  }
}
