import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
} from "typeorm";
import {
  MARKET_CITY,
  type FootballPosition,
  type Gender,
  type Level,
} from "./constants";

@Entity("users")
@Unique("users_email_key", ["email"])
@Unique("users_phone_number_key", ["phoneNumber"])
@Check("users_email_check", "email = lower(email)")
export class User {
  @PrimaryGeneratedColumn("uuid", { primaryKeyConstraintName: "users_pkey" })
  id: string;
  @Column({ type: "varchar", length: 254, nullable: true, select: false })
  email: string | null;
  @Column({ type: "varchar", length: 12, nullable: true }) phoneNumber:
    string | null;
  @Column({ type: "boolean", default: false }) moderator: boolean;
  @Column({ select: false }) passwordHash: string;
  @Column({ length: 80 }) name: string;
  @Column({ length: 80, default: MARKET_CITY }) city: string;
  @Column({ length: 500, default: "" }) bio: string;
  @Column({ type: "simple-array", default: "" }) sports: string[];
  @Column({ type: "varchar", length: 2048, nullable: true })
  avatarUrl: string | null;
  @Column({ type: "smallint", nullable: true }) age: number | null;
  @Column({ type: "varchar", length: 10, nullable: true })
  gender: Gender | null;
  @Column({ type: "varchar", length: 20, default: "all" }) level: Level;
  @Column({ type: "simple-array", default: "" })
  preferredPositions: FootballPosition[];
  @CreateDateColumn({ type: "timestamptz" }) createdAt: Date;
}
