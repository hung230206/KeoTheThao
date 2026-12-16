const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");
const { spawn } = require("node:child_process");
const path = require("node:path");
const net = require("node:net");
const { once } = require("node:events");
const { Client } = require("pg");
const { DataSource } = require("typeorm");
const { config } = require("dotenv");
const apiRoot = path.resolve(__dirname, "../..");
config({ path: path.join(apiRoot, ".env"), quiet: true });

test(
  "PostgreSQL HTTP integration: opponent matchmaking, concurrent selection, mine 3 tabs and history",
  { timeout: 90000 },
  async (t) => {
    const database = `keo_opp_${randomUUID().replaceAll("-", "")}`;
    const connection = {
      host: process.env.DATABASE_HOST ?? "localhost",
      port: Number(process.env.DATABASE_PORT ?? 55432),
      user: process.env.DATABASE_USER ?? "keo_the_thao",
      password: process.env.DATABASE_PASSWORD ?? "keo_the_thao",
      database: process.env.DATABASE_NAME ?? "keo_the_thao",
    };
    const admin = new Client(connection);
    await admin.connect();
    let server;
    let db;
    t.after(async () => {
      if (server && server.exitCode === null) {
        const exited = once(server, "exit");
        server.kill();
        await exited;
      }
      if (db?.isInitialized) await db.destroy();
      await admin.query(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
      await admin.end();
    });
    await admin.query(`CREATE DATABASE "${database}"`);
    db = new DataSource({
      type: "postgres",
      uuidExtension: "pgcrypto",
      installExtensions: false,
      host: connection.host,
      port: connection.port,
      username: connection.user,
      password: connection.password,
      database,
      entities: [path.join(apiRoot, "dist/**/*.entity.js")],
      migrations: [path.join(apiRoot, "dist/database/migrations/*.js")],
    });
    await db.initialize();
    await db.runMigrations();
    const schema = await db.driver.createSchemaBuilder().log();
    assert.equal(
      schema.upQueries.length,
      0,
      "Entities and migrations must describe the same schema",
    );

    const listener = net.createServer();
    listener.listen(0, "127.0.0.1");
    await once(listener, "listening");
    const port = listener.address().port;
    listener.close();
    await once(listener, "close");

    let logs = "";
    server = spawn(
      process.execPath,
      [
        "--require",
        path.join(__dirname, "twilio-transport.cjs"),
        "dist/main.js",
      ],
      {
        cwd: apiRoot,
        env: {
          ...process.env,
          NODE_ENV: "test",
          TRUST_PROXY: "loopback",
          TWILIO_VERIFY_SERVICE: "VA" + "1".repeat(32),
          TWILIO_API_KEY: "SK" + "2".repeat(32),
          TWILIO_API_SECRET: "test-transport-only",
          DATABASE_NAME: database,
          JWT_SECRET: randomBytes(48).toString("hex"),
          PORT: String(port),
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    server.stdout.on("data", (chunk) => {
      logs = (logs + chunk.toString()).slice(-8000);
    });
    server.stderr.on("data", (chunk) => {
      logs = (logs + chunk.toString()).slice(-8000);
    });
    const base = `http://127.0.0.1:${port}/api`;
    let ready = false;
    for (let i = 0; i < 80; i++) {
      try {
        if ((await fetch(`${base}/health`)).ok) {
          ready = true;
          break;
        }
      } catch {}
      if (server.exitCode !== null) break;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    assert.ok(ready, `API failed to start: ${logs}`);

    async function request(
      route,
      { cookie, method = "GET", body, headers = {} } = {},
    ) {
      const response = await fetch(`${base}${route}`, {
        method,
        headers: {
          "Content-Type": "application/json",
          "X-KT-Client": "web",
          ...(cookie ? { Cookie: cookie } : {}),
          ...headers,
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      return {
        status: response.status,
        data: await response.json().catch(() => null),
        cookie: response.headers.get("set-cookie")?.split(";")[0],
      };
    }

    async function register(phoneNumber, name) {
      const codeRes = await request("/auth/code", {
        method: "POST",
        body: { phoneNumber },
      });
      assert.equal(codeRes.status, 200, JSON.stringify(codeRes.data));
      const result = await request("/auth/register", {
        method: "POST",
        body: { phoneNumber, name, code: "902631", password: "TestTeam2026!" },
      });
      assert.equal(result.status, 201, JSON.stringify(result.data));
      return result;
    }

    const host = await register("0900000201", "Chủ đội A");
    const teamB = await register("0900000202", "Đội trưởng B");
    const teamC = await register("0900000203", "Đội trưởng C");
    const other = await register("0900000204", "Người chơi khác");

    const day1 = new Date(Date.now() + 2 * 86400000);
    day1.setUTCHours(12, 0, 0, 0); // 19:00 UTC+7
    const day2 = new Date(Date.now() + 4 * 86400000);
    day2.setUTCHours(11, 0, 0, 0); // 18:00 UTC+7

    const opponentBody = (overrides = {}) => ({
      matchType: "opponent",
      title: "FC Ninh Kiều tìm đối sân 5",
      pitchSize: 5,
      level: "intermediate",
      district: "Ninh Kiều",
      venue: "Sân bóng đá Đại học Cần Thơ",
      address: "Đường 3/2, Xuân Khánh",
      startsAt: day1.toISOString(),
      durationMinutes: 90,
      contactPhone: "0912345678",
      description: "Đá giao lưu vui vẻ, chia sân 50/50.",
      ...overrides,
    });

    const teammateBody = (overrides = {}) => ({
      matchType: "teammate",
      title: "Tuyển thêm đồng đội sân 7",
      sport: "football",
      pitchSize: 7,
      level: "all",
      district: "Ninh Kiều",
      venue: "Sân bóng đá Hưng Lợi",
      address: "12 Nguyễn Văn Linh",
      startsAt: day1.toISOString(),
      durationMinutes: 90,
      recruitmentCount: 13,
      fee: 50000,
      contactPhone: "0900000201",
      description: "Thiếu 2 cầu thủ.",
      positions: [],
      ...overrides,
    });

    let oppMatch1;
    let oppMatch2;
    let teammateMatch;

    await t.test(
      "create opponent match persists contact phone and supports 4 combinable filters",
      async () => {
        // Missing contactPhone must fail
        assert.equal(
          (
            await request("/matches", {
              method: "POST",
              cookie: host.cookie,
              body: opponentBody({ contactPhone: undefined }),
            })
          ).status,
          400,
        );
        // Invalid pitchSize must fail
        assert.equal(
          (
            await request("/matches", {
              method: "POST",
              cookie: host.cookie,
              body: opponentBody({ pitchSize: 11 }),
            })
          ).status,
          400,
        );
        // Non-football sport must fail
        assert.equal(
          (
            await request("/matches", {
              method: "POST",
              cookie: host.cookie,
              body: opponentBody({ sport: "badminton" }),
            })
          ).status,
          400,
        );

        const created1 = await request("/matches", {
          method: "POST",
          cookie: host.cookie,
          body: opponentBody(),
        });
        assert.equal(created1.status, 201, JSON.stringify(created1.data));
        oppMatch1 = created1.data;
        assert.equal(oppMatch1.matchType, "opponent");
        assert.equal(oppMatch1.opponentStatus, "looking");
        assert.equal(oppMatch1.pitchSize, 5);
        assert.equal("contactPhone" in oppMatch1, false);
        assert.equal(oppMatch1.host.id, host.data.id);
        assert.equal(oppMatch1.host.name, "Chủ đội A");

        // Contact endpoint returns saved match contactPhone for authenticated users
        assert.equal(
          (await request(`/matches/${oppMatch1.id}/contact`)).status,
          401,
        );
        const contact = await request(`/matches/${oppMatch1.id}/contact`, {
          cookie: teamB.cookie,
        });
        assert.equal(contact.status, 200);
        assert.equal(contact.data.phoneNumber, "+84912345678");

        // Public detail and listing do not leak contactPhone
        const publicDetail = await request(`/matches/${oppMatch1.id}`);
        assert.equal(publicDetail.status, 200);
        assert.equal("contactPhone" in publicDetail.data, false);
        assert.equal("phoneNumber" in publicDetail.data.host, false);

        // Create a second opponent match with different pitchSize, district, level, and date
        const created2 = await request("/matches", {
          method: "POST",
          cookie: host.cookie,
          body: opponentBody({
            title: "FC Cái Răng tìm đối sân 7",
            pitchSize: 7,
            level: "advanced",
            district: "Cái Răng",
            startsAt: day2.toISOString(),
            contactPhone: "0988776655",
          }),
        });
        assert.equal(created2.status, 201);
        oppMatch2 = created2.data;

        // Create a teammate match to ensure matchType=opponent excludes it
        const createdTeammate = await request("/matches", {
          method: "POST",
          cookie: host.cookie,
          body: teammateBody(),
        });
        assert.equal(createdTeammate.status, 201);
        teammateMatch = createdTeammate.data;

        const allOpponents = await request("/matches?matchType=opponent");
        assert.equal(allOpponents.status, 200);
        assert.equal(allOpponents.data.total, 2);
        assert.ok(
          allOpponents.data.items.every((m) => m.matchType === "opponent"),
        );

        // Combined 4-criteria filter: pitchSize + district + time range + level
        const from1 = encodeURIComponent(
          new Date(day1.getTime() - 3600000).toISOString(),
        );
        const to1 = encodeURIComponent(
          new Date(day1.getTime() + 3600000).toISOString(),
        );
        const combined = await request(
          `/matches?matchType=opponent&pitchSize=5&district=${encodeURIComponent("Ninh Kiều")}&level=intermediate&from=${from1}&to=${to1}`,
        );
        assert.equal(combined.status, 200);
        assert.equal(combined.data.total, 1);
        assert.equal(combined.data.items[0].id, oppMatch1.id);

        // Mismatched combination returns 0
        const mismatch = await request(
          `/matches?matchType=opponent&pitchSize=7&district=${encodeURIComponent("Ninh Kiều")}&level=intermediate&from=${from1}&to=${to1}`,
        );
        assert.equal(mismatch.status, 200);
        assert.equal(mismatch.data.total, 0);
      },
    );

    let winnerUser;
    let loserUser;

    await t.test(
      "opponent requests enforce host-only selection and concurrent selection only locks one team",
      async () => {
        // Teammate individual endpoint still rejects opponent matches (400)
        assert.equal(
          (
            await request(`/matches/${oppMatch1.id}/requests`, {
              method: "POST",
              cookie: teamB.cookie,
              body: { contactPhone: "0901112222" },
            })
          ).status,
          400,
        );

        // Host cannot challenge own match
        assert.equal(
          (
            await request(`/matches/${oppMatch1.id}/opponent-requests`, {
              method: "POST",
              cookie: host.cookie,
              body: { teamName: "Tự đấu" },
            })
          ).status,
          400,
        );

        const reqB = await request(
          `/matches/${oppMatch1.id}/opponent-requests`,
          {
            method: "POST",
            cookie: teamB.cookie,
            body: {
              teamName: "FC Tây Đô",
              contactPhone: "0901112222",
              message: "Nhận kèo sân 5 tối nay!",
            },
          },
        );
        assert.equal(reqB.status, 201);
        assert.equal(reqB.data.status, "pending");

        const reqC = await request(
          `/matches/${oppMatch1.id}/opponent-requests`,
          {
            method: "POST",
            cookie: teamC.cookie,
            body: {
              teamName: "FC Bến Ninh Kiều",
              contactPhone: "0903334444",
              message: "Đội mình sẵn sàng đá đúng giờ.",
            },
          },
        );
        assert.equal(reqC.status, 201);

        // Non-host cannot view requests or select opponent
        assert.equal(
          (
            await request(`/matches/${oppMatch1.id}/opponent-requests`, {
              cookie: teamB.cookie,
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await request(
              `/matches/${oppMatch1.id}/opponent-requests/${reqB.data.id}`,
              {
                method: "PATCH",
                cookie: teamB.cookie,
                body: { status: "accepted" },
              },
            )
          ).status,
          403,
        );

        // Concurrent selection: host attempts to select both teams at the same time
        const [pickB, pickC] = await Promise.all([
          request(
            `/matches/${oppMatch1.id}/opponent-requests/${reqB.data.id}`,
            {
              method: "PATCH",
              cookie: host.cookie,
              body: { status: "accepted" },
            },
          ),
          request(
            `/matches/${oppMatch1.id}/opponent-requests/${reqC.data.id}`,
            {
              method: "PATCH",
              cookie: host.cookie,
              body: { status: "accepted" },
            },
          ),
        ]);
        assert.deepEqual([pickB.status, pickC.status].sort(), [200, 409]);

        winnerUser = pickB.status === 200 ? teamB : teamC;
        loserUser = pickB.status === 200 ? teamC : teamB;

        // Reload detail and confirm opponentStatus === "matched" and exactly one accepted opponent
        const detail = await request(`/matches/${oppMatch1.id}`);
        assert.equal(detail.status, 200);
        assert.equal(detail.data.opponentStatus, "matched");
        assert.equal(detail.data.selectedOpponent.id, winnerUser.data.id);

        const allReqs = await request(
          `/matches/${oppMatch1.id}/opponent-requests`,
          {
            cookie: host.cookie,
          },
        );
        assert.equal(allReqs.status, 200);
        assert.equal(
          allReqs.data.filter((r) => r.status === "accepted").length,
          1,
        );
        assert.equal(
          allReqs.data.filter((r) => r.status === "rejected").length,
          1,
        );

        // Another team cannot send a new request after opponent is matched
        assert.equal(
          (
            await request(`/matches/${oppMatch1.id}/opponent-requests`, {
              method: "POST",
              cookie: other.cookie,
              body: { teamName: "FC Muộn" },
            })
          ).status,
          409,
        );

        // Matched opponent match stays visible on /matches?matchType=opponent with opponentStatus=matched,
        // and excluded when filtering opponentStatus=looking
        const lookingOnly = await request(
          "/matches?matchType=opponent&opponentStatus=looking",
        );
        assert.equal(
          lookingOnly.data.items.some((m) => m.id === oppMatch1.id),
          false,
        );
        assert.equal(
          lookingOnly.data.items.some((m) => m.id === oppMatch2.id),
          true,
        );
      },
    );

    await t.test(
      "GET /api/matches/mine returns hosted, requests and opponents tabs with exact counts and roles",
      async () => {
        assert.equal((await request("/matches/mine")).status, 401);

        // Host also submits a request to another user's match, and withdraws an opponent request
        const otherHostMatch = (
          await request("/matches", {
            method: "POST",
            cookie: other.cookie,
            body: opponentBody({
              title: "FC Bình Thủy giao hữu",
              district: "Bình Thủy",
              contactPhone: "0905556666",
            }),
          })
        ).data;
        const hostSentReq = await request(
          `/matches/${otherHostMatch.id}/opponent-requests`,
          {
            method: "POST",
            cookie: host.cookie,
            body: { teamName: "FC Đội A" },
          },
        );
        assert.equal(hostSentReq.status, 201);
        // Immediate withdraw for pending opponent request
        assert.equal(
          (
            await request(
              `/matches/${otherHostMatch.id}/opponent-requests/me`,
              {
                method: "DELETE",
                cookie: host.cookie,
              },
            )
          ).status,
          200,
        );

        const hostMine = await request("/matches/mine", {
          cookie: host.cookie,
        });
        assert.equal(hostMine.status, 200);
        // Host created 3 matches: oppMatch1 (matched), oppMatch2 (looking), teammateMatch
        assert.equal(hostMine.data.hosted.length, 3);
        // Host sent 1 request (withdrawn/cancelled) -> still visible in requests tab
        assert.equal(hostMine.data.requests.length, 1);
        assert.equal(hostMine.data.requests[0].status, "cancelled");
        assert.equal(hostMine.data.requests[0].match.id, otherHostMatch.id);
        // Opponents tab contains ONLY hosted opponent matches that have selected an opponent
        assert.equal(hostMine.data.opponents.length, 1);
        assert.equal(hostMine.data.opponents[0].id, oppMatch1.id);
        assert.equal(hostMine.data.opponents[0].opponentStatus, "matched");

        // Loser sees their rejected request in requests tab
        const loserMine = await request("/matches/mine", {
          cookie: loserUser.cookie,
        });
        assert.equal(loserMine.status, 200);
        assert.equal(loserMine.data.requests.length, 1);
        assert.equal(loserMine.data.requests[0].status, "rejected");
        assert.equal(loserMine.data.requests[0].match.id, oppMatch1.id);

        await db.query("UPDATE matches SET hidden = true WHERE id = $1", [
          oppMatch1.id,
        ]);
        try {
          assert.equal((await request(`/matches/${oppMatch1.id}`)).status, 404);
          const hiddenHostMine = await request("/matches/mine", {
            cookie: host.cookie,
          });
          assert.equal(hiddenHostMine.status, 200);
          assert.ok(
            !hiddenHostMine.data.hosted.some(
              (item) => item.id === oppMatch1.id,
            ),
          );
          assert.ok(
            !hiddenHostMine.data.opponents.some(
              (item) => item.id === oppMatch1.id,
            ),
          );
          const hiddenWinnerMine = await request("/matches/mine", {
            cookie: winnerUser.cookie,
          });
          assert.equal(hiddenWinnerMine.status, 200);
          assert.ok(
            !hiddenWinnerMine.data.requests.some(
              (item) => item.match.id === oppMatch1.id,
            ),
          );
        } finally {
          await db.query("UPDATE matches SET hidden = false WHERE id = $1", [
            oppMatch1.id,
          ]);
        }
      },
    );

    await t.test(
      "GET /api/matches/history covers ended and cancelled matches for all 3 roles and excludes upcoming/rejected/withdrawn/others",
      async () => {
        assert.equal((await request("/matches/history")).status, 401);

        // Setup scenario for `winnerUser` to have all 3 roles in history + exclusions:
        // 1) Hosted by winnerUser -> ended by duration elapsed (status still 'open')
        const hostedEnded = (
          await request("/matches", {
            method: "POST",
            cookie: winnerUser.cookie,
            body: opponentBody({ title: "Kèo mình tổ chức đã hết giờ" }),
          })
        ).data;
        await db.query(
          `UPDATE matches SET "startsAt" = now() - interval '3 hours', "durationMinutes" = 90 WHERE id = $1`,
          [hostedEnded.id],
        );

        // 2) Hosted by winnerUser -> cancelled
        const hostedCancelled = (
          await request("/matches", {
            method: "POST",
            cookie: winnerUser.cookie,
            body: teammateBody({ title: "Kèo mình tổ chức bị hủy" }),
          })
        ).data;
        assert.equal(
          (
            await request(`/matches/${hostedCancelled.id}/status`, {
              method: "PATCH",
              cookie: winnerUser.cookie,
              body: { status: "cancelled" },
            })
          ).status,
          200,
        );

        // 3) Hosted by winnerUser -> ongoing (startsAt 20m ago, duration 90m) -> MUST BE EXCLUDED
        const hostedOngoing = (
          await request("/matches", {
            method: "POST",
            cookie: winnerUser.cookie,
            body: opponentBody({ title: "Kèo đang diễn ra không vào lịch sử" }),
          })
        ).data;
        await db.query(
          `UPDATE matches SET "startsAt" = now() - interval '20 minutes', "durationMinutes" = 90 WHERE id = $1`,
          [hostedOngoing.id],
        );

        // 4) Teammate match hosted by `host`, winnerUser accepted, then completed -> INCLUDED (player)
        const joinTeammate = await request(
          `/matches/${teammateMatch.id}/requests`,
          {
            method: "POST",
            cookie: winnerUser.cookie,
            body: { contactPhone: "0900000202" },
          },
        );
        assert.equal(joinTeammate.status, 201);
        assert.equal(
          (
            await request(
              `/matches/${teammateMatch.id}/requests/${joinTeammate.data.id}`,
              {
                method: "PATCH",
                cookie: host.cookie,
                body: { status: "accepted" },
              },
            )
          ).status,
          200,
        );
        await db.query(
          `UPDATE matches SET "startsAt" = now() - interval '2 hours' WHERE id = $1`,
          [teammateMatch.id],
        );
        assert.equal(
          (
            await request(`/matches/${teammateMatch.id}/status`, {
              method: "PATCH",
              cookie: host.cookie,
              body: { status: "completed" },
            })
          ).status,
          200,
        );

        // 5) Opponent match `oppMatch1` where winnerUser was selected as opponent -> cancel it -> INCLUDED (opponent)
        assert.equal(
          (
            await request(`/matches/${oppMatch1.id}/status`, {
              method: "PATCH",
              cookie: host.cookie,
              body: { status: "cancelled" },
            })
          ).status,
          200,
        );

        // 6) Opponent match `oppMatch2` -> winnerUser submits then withdraws, host cancels -> MUST BE EXCLUDED
        assert.equal(
          (
            await request(`/matches/${oppMatch2.id}/opponent-requests`, {
              method: "POST",
              cookie: winnerUser.cookie,
              body: { teamName: "Rút kèo" },
            })
          ).status,
          201,
        );
        assert.equal(
          (
            await request(`/matches/${oppMatch2.id}/opponent-requests/me`, {
              method: "DELETE",
              cookie: winnerUser.cookie,
            })
          ).status,
          200,
        );
        assert.equal(
          (
            await request(`/matches/${oppMatch2.id}/status`, {
              method: "PATCH",
              cookie: host.cookie,
              body: { status: "cancelled" },
            })
          ).status,
          200,
        );

        // 7) Unrelated ended match hosted by `other` -> MUST BE EXCLUDED for winnerUser
        const unrelatedEnded = (
          await request("/matches", {
            method: "POST",
            cookie: other.cookie,
            body: opponentBody({ title: "Kèo người khác đã kết thúc" }),
          })
        ).data;
        await db.query(
          `UPDATE matches SET "startsAt" = now() - interval '4 hours' WHERE id = $1`,
          [unrelatedEnded.id],
        );

        // Check winnerUser history
        const hist = await request("/matches/history?page=1&limit=10", {
          cookie: winnerUser.cookie,
        });
        assert.equal(hist.status, 200);
        assert.equal(hist.data.total, 4);
        assert.equal(hist.data.page, 1);
        assert.equal(hist.data.limit, 10);

        const byId = new Map(hist.data.items.map((item) => [item.id, item]));
        assert.equal(byId.get(hostedEnded.id)?.myRole, "host");
        assert.equal(byId.get(hostedCancelled.id)?.myRole, "host");
        assert.equal(byId.get(teammateMatch.id)?.myRole, "player");
        assert.equal(byId.get(oppMatch1.id)?.myRole, "opponent");

        assert.equal(byId.has(hostedOngoing.id), false);
        assert.equal(byId.has(oppMatch2.id), false);
        assert.equal(byId.has(unrelatedEnded.id), false);

        // Every history card can be opened in detail
        for (const item of hist.data.items) {
          assert.equal((await request(`/matches/${item.id}`)).status, 200);
        }

        // Pagination check
        const page1 = await request("/matches/history?page=1&limit=2", {
          cookie: winnerUser.cookie,
        });
        const page2 = await request("/matches/history?page=2&limit=2", {
          cookie: winnerUser.cookie,
        });
        assert.equal(page1.data.items.length, 2);
        assert.equal(page2.data.items.length, 2);
        assert.equal(page1.data.total, 4);
        assert.notEqual(page1.data.items[0].id, page2.data.items[0].id);

        // Loser (who was rejected on oppMatch1) MUST NOT see oppMatch1 in history
        const loserHist = await request("/matches/history", {
          cookie: loserUser.cookie,
        });
        assert.equal(loserHist.status, 200);
        assert.equal(loserHist.data.total, 0);
      },
    );
  },
);
