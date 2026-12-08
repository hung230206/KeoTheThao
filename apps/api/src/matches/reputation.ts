import type { EntityManager } from "typeorm";
import { MARKET_CITY } from "../domain/constants";

type Reputation = { average: number; count: number };

export async function loadReputation(
  manager: EntityManager,
  userIds: string[],
) {
  if (!userIds.length) return new Map<string, Reputation>();
  const rows = await manager.query<({ userId: string } & Reputation)[]>(
    `
    SELECT "targetId" AS "userId", round(avg(score), 1)::float AS average, count(*)::int AS count
    FROM user_ratings r JOIN matches m ON m.id = r."matchId"
    WHERE r."targetId" = ANY($1::uuid[]) AND m.city = $2 AND m.sport = 'football'
    GROUP BY r."targetId"
  `,
    [[...new Set(userIds)], MARKET_CITY],
  );
  return new Map(
    rows.map(({ userId, average, count }) => [userId, { average, count }]),
  );
}
