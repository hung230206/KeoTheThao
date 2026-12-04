import type { EntityManager } from "typeorm";

type Reputation = { average: number; count: number };

export async function loadReputation(
  manager: EntityManager,
  userIds: string[],
) {
  if (!userIds.length) return new Map<string, Reputation>();
  const rows = await manager.query<({ userId: string } & Reputation)[]>(
    `
    SELECT "targetId" AS "userId", round(avg(score), 1)::float AS average, count(*)::int AS count
    FROM user_ratings WHERE "targetId" = ANY($1::uuid[]) GROUP BY "targetId"
  `,
    [[...new Set(userIds)]],
  );
  return new Map(
    rows.map(({ userId, average, count }) => [userId, { average, count }]),
  );
}
