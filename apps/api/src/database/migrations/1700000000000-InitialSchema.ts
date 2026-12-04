import { MigrationInterface, QueryRunner } from "typeorm";

export class InitialSchema1700000000000 implements MigrationInterface {
  name = "InitialSchema1700000000000";

  public async up(_queryRunner: QueryRunner): Promise<void> {
    // Supported PostgreSQL versions provide gen_random_uuid() directly.
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    return Promise.resolve();
  }
}
