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
  "PostgreSQL HTTP integration: identity, permissions, roster limits and concurrent approvals",
  { timeout: 90000 },
  async (t) => {
    const database = `keo_test_${randomUUID().replaceAll("-", "")}`;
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
        cookieHeader: response.headers.get("set-cookie"),
      };
    }
    const requestCode = (phoneNumber) =>
      request("/auth/code", {
        method: "POST",
        headers: { "X-Forwarded-For": `192.0.2.${phoneNumber.slice(-3)}` },
        body: { phoneNumber },
      });
    const validCode = "902631";
    async function register(phoneNumber, name, profile = {}) {
      assert.equal((await requestCode(phoneNumber)).status, 200);
      const result = await request("/auth/register", {
        method: "POST",
        body: {
          phoneNumber,
          name,
          code: validCode,
          password: "TestTeam2026!",
          ...profile,
        },
      });
      assert.equal(result.status, 201, JSON.stringify(result.data));
      return result;
    }
    const host = await register("0900000100", "Chủ kèo");
    const a = await register("0900000101", "Người chơi A");
    const b = await register("0900000102", "Người chơi B");
    const c = await register("0900000103", "Người chơi C");
    const d = await register("0900000104", "Người chơi D");
    let match;
    const matchBody = (overrides) => ({
      title: "Giao lưu bóng đá cuối tuần",
      sport: "football",
      pitchSize: 5,
      level: "all",
      district: "Bình Thạnh",
      venue: "Sân kiểm thử",
      address: "12 Nguyễn Văn A",
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      durationMinutes: 90,
      capacity: 3,
      fee: 60000,
      description: "Đến trước 10 phút.",
      positions: [],
      ...overrides,
    });
    const editBody = (item) => {
      const {
        title,
        level,
        district,
        venue,
        address,
        startsAt,
        durationMinutes,
        fee,
        description,
      } = item;
      return {
        title,
        level,
        district,
        venue,
        address,
        startsAt,
        durationMinutes,
        fee,
        description,
      };
    };

    await t.test(
      "registration/login, private profile and CSRF protection",
      async () => {
        assert.equal(host.data.phoneNumber, "+84900000100");
        assert.equal("passwordHash" in host.data, false);
        assert.equal(host.data.level, "all");
        assert.equal(host.data.avatarUrl, null);
        assert.deepEqual(host.data.preferredPositions, []);
        assert.match(host.cookieHeader, /HttpOnly/);
        assert.match(host.cookieHeader, /SameSite=Lax/);
        assert.equal((await requestCode("0900000100")).status, 200);
        assert.equal(
          (
            await request("/auth/register", {
              method: "POST",
              body: {
                phoneNumber: "0900000100",
                name: "Trùng",
                code: validCode,
                password: "TestTeam2026!",
              },
            })
          ).status,
          409,
        );
        assert.equal(
          (
            await request("/auth/login", {
              method: "POST",
              body: { phoneNumber: "0900000100", password: "wrong-password" },
            })
          ).status,
          401,
        );
        assert.equal(
          (
            await request("/auth/login", {
              method: "POST",
              body: { phoneNumber: "0900000100", password: "TestTeam2026!" },
            })
          ).status,
          200,
        );
        assert.equal((await request("/auth/me")).status, 401);
        assert.equal(
          (await request("/auth/me", { cookie: "kt_session=forged" })).status,
          401,
        );
        assert.equal(
          (await request("/auth/me", { cookie: a.cookie })).data.name,
          "Người chơi A",
        );
        const profile = await request("/auth/me", {
          method: "PATCH",
          cookie: a.cookie,
          body: {
            name: "Cầu thủ A",
            bio: "Thủ môn",
            sports: ["football"],
            avatarUrl: "https://example.com/avatar.png",
            age: 29,
            gender: "other",
            level: "advanced",
            preferredPositions: ["GK", "DF"],
          },
        });
        assert.equal(profile.status, 200);
        const profilePath = "/users/" + a.data.id;
        const publicProfile = await request(profilePath);
        assert.equal(publicProfile.status, 200);
        assert.deepEqual(publicProfile.data, {
          id: a.data.id,
          name: "Cầu thủ A",
          avatarUrl: "https://example.com/avatar.png",
          age: 29,
          gender: "other",
          level: "advanced",
          preferredPositions: ["GK", "DF"],
        });
        assert.equal(
          (
            await request(profilePath, {
              method: "PATCH",
              cookie: b.cookie,
              body: { name: "Sai" },
            })
          ).status,
          404,
        );
        assert.equal(
          (
            await request("/auth/me", {
              method: "PATCH",
              cookie: b.cookie,
              body: { id: a.data.id, name: "Sai" },
            })
          ).status,
          400,
        );
        assert.equal((await request("/users/" + randomUUID())).status, 404);

        const invalid = await request("/auth/me", {
          method: "PATCH",
          cookie: a.cookie,
          body: {
            name: "Cầu thủ A",
            avatarUrl: "javascript:alert(1)",
            preferredPositions: ["GK", "GK"],
          },
        });
        assert.equal(invalid.status, 400);
        assert.deepEqual((await request(profilePath)).data, publicProfile.data);

        const cleared = await request("/auth/me", {
          method: "PATCH",
          cookie: a.cookie,
          body: {
            name: "Cầu thủ A",
            age: null,
            gender: null,
            avatarUrl: null,
            preferredPositions: [],
          },
        });
        assert.equal(cleared.status, 200);
        assert.equal(cleared.data.level, "advanced");
        assert.equal(cleared.data.age, null);
        assert.equal(cleared.data.avatarUrl, null);
        assert.equal(cleared.data.gender, null);
        assert.deepEqual(cleared.data.preferredPositions, []);
        assert.equal(
          (
            await request("/auth/logout", {
              method: "POST",
              headers: { "X-KT-Client": "" },
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await request("/auth/logout", {
              method: "POST",
              headers: { Origin: "https://evil.invalid" },
            })
          ).status,
          403,
        );
        const temporary = await request("/auth/login", {
          method: "POST",
          body: { phoneNumber: "+84900000102", password: "TestTeam2026!" },
        });
        assert.equal(temporary.status, 200);
        assert.match(
          (
            await request("/auth/logout", {
              method: "POST",
              cookie: temporary.cookie,
            })
          ).cookieHeader,
          /Expires=Thu, 01 Jan 1970/,
        );
        assert.equal(
          (await request("/auth/me", { cookie: temporary.cookie })).status,
          401,
        );
        assert.equal(
          (await request("/auth/me", { cookie: b.cookie })).status,
          200,
        );
      },
    );
    await t.test(
      "create validates dates, limits and permissions; discovery supports filters and pagination",
      async () => {
        assert.equal(
          (await request("/matches", { method: "POST", body: matchBody({}) }))
            .status,
          401,
        );
        assert.equal(
          (
            await request("/matches", {
              method: "POST",
              cookie: host.cookie,
              body: matchBody({ startsAt: "2000-01-01T00:00:00Z" }),
            })
          ).status,
          400,
        );
        assert.equal(
          (
            await request("/matches", {
              method: "POST",
              cookie: host.cookie,
              body: matchBody({
                capacity: 2,
                positions: [{ name: "Thủ môn", quantity: 2 }],
              }),
            })
          ).status,
          400,
        );
        assert.equal(
          (
            await request("/matches", {
              method: "POST",
              cookie: host.cookie,
              body: matchBody({ extraField: true }),
            })
          ).status,
          400,
        );
        const created = await request("/matches", {
          method: "POST",
          cookie: host.cookie,
          body: matchBody({}),
        });
        assert.equal(created.status, 201, JSON.stringify(created.data));
        match = created.data;
        assert.equal(match.pitchSize, 5);
        assert.equal(match.playerCount, 1);
        assert.equal(match.spotsLeft, 2);
        assert.equal("phoneNumber" in match.host, false);
        assert.equal("passwordHash" in match.host, false);
        const found = await request(
          "/matches?sport=football&q=cu%E1%BB%91i&limit=1",
        );
        assert.equal(found.status, 200);
        assert.equal(found.data.total, 1);
        assert.equal(found.data.items.length, 1);
        assert.equal((await request("/matches?sport=tennis")).status, 400);
        assert.equal((await request("/matches?q=%25")).data.total, 0);
        assert.equal((await request("/matches?limit=1000")).status, 400);
        assert.equal((await request("/matches/not-a-uuid")).status, 400);
        assert.equal((await request(`/matches/${randomUUID()}`)).status, 404);
      },
    );
    await t.test(
      "football pitch sizes are validated and persist across edits",
      async () => {
        const post = (body) =>
          request("/matches", { method: "POST", cookie: host.cookie, body });
        assert.equal(
          (await post(matchBody({ pitchSize: undefined }))).status,
          400,
        );
        assert.equal((await post(matchBody({ pitchSize: 6 }))).status, 400);
        assert.equal(
          (await post(matchBody({ sport: "badminton", pitchSize: 5 }))).status,
          400,
        );
        assert.equal(
          (await post(matchBody({ sport: "badminton", pitchSize: undefined })))
            .status,
          400,
        );
        assert.equal((await request("/matches?sport=badminton")).status, 400);
        assert.equal(
          (await request("/matches?matchType=bad-type")).status,
          400,
        );
        const fixture = await post(
          matchBody({ title: "Kèo phạm vi kiểm thử" }),
        );
        assert.equal(fixture.status, 201);
        const fixturePath = "/matches/" + fixture.data.id;
        assert.equal(fixture.data.matchType, "teammate");
        await db.query(
          `UPDATE matches SET "matchType" = 'opponent' WHERE id = $1`,
          [fixture.data.id],
        );
        assert.equal(
          (await request("/matches?q=phạm vi kiểm thử")).data.total,
          0,
        );
        assert.equal(
          (await request("/matches?q=phạm vi kiểm thử&matchType=opponent")).data
            .items[0].id,
          fixture.data.id,
        );
        assert.equal(
          (
            await request(fixturePath + "/requests", {
              method: "POST",
              cookie: a.cookie,
              body: {},
            })
          ).status,
          400,
        );
        await db.query(
          `UPDATE matches SET sport = 'badminton', "pitchSize" = NULL WHERE id = $1`,
          [fixture.data.id],
        );
        assert.equal((await request(fixturePath)).status, 404);
        assert.equal(
          (await request(fixturePath + "/contact", { cookie: a.cookie }))
            .status,
          404,
        );
        assert.equal(
          (await request("/matches?q=phạm vi kiểm thử&matchType=opponent")).data
            .total,
          0,
        );
        assert.ok(
          !(
            await request("/matches/mine", { cookie: host.cookie })
          ).data.hosted.some((m) => m.id === fixture.data.id),
        );
        const path = "/matches/" + match.id;
        const updated = await request(path, {
          method: "PATCH",
          cookie: host.cookie,
          body: { ...editBody(match), pitchSize: 7 },
        });
        assert.equal(updated.status, 200);
        assert.equal((await request(path)).data.pitchSize, 7);
        assert.equal(
          (
            await request(fixturePath, {
              method: "PATCH",
              cookie: host.cookie,
              body: { ...editBody(fixture.data), pitchSize: 7 },
            })
          ).status,
          404,
        );
      },
    );
    await t.test(
      "join, host-only approval, reject, resubmit, withdraw and edit are persisted",
      async () => {
        assert.equal(
          (
            await request(`/matches/${match.id}/requests`, {
              method: "POST",
              cookie: host.cookie,
              body: {},
            })
          ).status,
          400,
        );
        const joined = await request(`/matches/${match.id}/requests`, {
          method: "POST",
          cookie: a.cookie,
          body: { message: "Cho mình một suất!" },
        });
        assert.equal(joined.status, 201);
        assert.equal(joined.data.status, "pending");
        assert.equal(
          (
            await request(`/matches/${match.id}/requests`, {
              method: "POST",
              cookie: a.cookie,
              body: {},
            })
          ).status,
          409,
        );
        assert.equal(
          (await request(`/matches/${match.id}/requests`, { cookie: b.cookie }))
            .status,
          403,
        );
        assert.equal(
          (
            await request(`/matches/${match.id}/requests/${joined.data.id}`, {
              method: "PATCH",
              cookie: b.cookie,
              body: { status: "accepted" },
            })
          ).status,
          403,
        );
        const pending = await request(`/matches/${match.id}/requests`, {
          cookie: host.cookie,
        });
        assert.equal(pending.data.length, 1);
        assert.equal(pending.data[0].message, "Cho mình một suất!");
        assert.equal("phoneNumber" in pending.data[0].user, false);
        assert.equal(
          (
            await request(`/matches/${match.id}/requests/${joined.data.id}`, {
              method: "PATCH",
              cookie: host.cookie,
              body: { status: "rejected" },
            })
          ).status,
          200,
        );
        const again = await request(`/matches/${match.id}/requests`, {
          method: "POST",
          cookie: a.cookie,
          body: {},
        });
        assert.equal(again.data.id, joined.data.id);
        assert.equal(
          (
            await request(`/matches/${match.id}/requests/${joined.data.id}`, {
              method: "PATCH",
              cookie: host.cookie,
              body: { status: "accepted" },
            })
          ).status,
          200,
        );
        assert.equal(
          (await request(`/matches/${match.id}`)).data.playerCount,
          2,
        );
        assert.equal(
          (await request("/matches/mine", { cookie: a.cookie })).data
            .requests[0].status,
          "accepted",
        );
        assert.equal(
          (
            await request(`/matches/${match.id}/requests/me`, {
              method: "DELETE",
              cookie: a.cookie,
            })
          ).status,
          200,
        );
        assert.equal(
          (await request(`/matches/${match.id}`)).data.playerCount,
          1,
        );
        assert.equal(
          (
            await request(`/matches/${match.id}`, {
              method: "PATCH",
              cookie: b.cookie,
              body: editBody(match),
            })
          ).status,
          403,
        );
        const edited = await request(`/matches/${match.id}`, {
          method: "PATCH",
          cookie: host.cookie,
          body: { ...editBody(match), title: "Đổi tên kèo giao lưu" },
        });
        assert.equal(edited.status, 200);
        assert.equal(edited.data.title, "Đổi tên kèo giao lưu");
      },
    );
    await t.test(
      "simultaneous approvals never overbook the last spot",
      async () => {
        const game = (
          await request("/matches", {
            method: "POST",
            cookie: host.cookie,
            body: matchBody({ capacity: 2 }),
          })
        ).data;
        const requests = await Promise.all(
          [a, b].map((u) =>
            request(`/matches/${game.id}/requests`, {
              method: "POST",
              cookie: u.cookie,
              body: {},
            }),
          ),
        );
        assert.ok(requests.every((r) => r.status === 201));
        const approvals = await Promise.all(
          requests.map((r) =>
            request(`/matches/${game.id}/requests/${r.data.id}`, {
              method: "PATCH",
              cookie: host.cookie,
              body: { status: "accepted" },
            }),
          ),
        );
        assert.deepEqual(approvals.map((r) => r.status).sort(), [200, 409]);
        const final = (await request(`/matches/${game.id}`)).data;
        assert.equal(final.playerCount, 2);
        assert.equal(final.spotsLeft, 0);
        assert.equal(
          (
            await request(`/matches/${game.id}/requests`, {
              method: "POST",
              cookie: c.cookie,
              body: {},
            })
          ).status,
          409,
        );
        const available = (await request("/matches?available=true")).data.items;
        assert.equal(
          available.some((m) => m.id === game.id),
          false,
        );
      },
    );
    await t.test(
      "position quotas and reserved general slots cannot be bypassed",
      async () => {
        const game = (
          await request("/matches", {
            method: "POST",
            cookie: host.cookie,
            body: matchBody({
              capacity: 4,
              positions: [
                { name: "Thủ môn", quantity: 1 },
                { name: "Tiền đạo", quantity: 1 },
              ],
            }),
          })
        ).data;
        const goalie = game.positions.find((p) => p.name === "Thủ môn").id;
        assert.equal(
          (
            await request(`/matches/${game.id}/requests`, {
              method: "POST",
              cookie: d.cookie,
              body: { positionId: randomUUID() },
            })
          ).status,
          400,
        );
        const joins = await Promise.all(
          [a, b].map((u) =>
            request(`/matches/${game.id}/requests`, {
              method: "POST",
              cookie: u.cookie,
              body: { positionId: goalie },
            }),
          ),
        );
        const decisions = await Promise.all(
          joins.map((r) =>
            request(`/matches/${game.id}/requests/${r.data.id}`, {
              method: "PATCH",
              cookie: host.cookie,
              body: { status: "accepted" },
            }),
          ),
        );
        assert.deepEqual(decisions.map((r) => r.status).sort(), [200, 409]);
        const general = await request(`/matches/${game.id}/requests`, {
          method: "POST",
          cookie: c.cookie,
          body: {},
        });
        assert.equal(
          (
            await request(`/matches/${game.id}/requests/${general.data.id}`, {
              method: "PATCH",
              cookie: host.cookie,
              body: { status: "accepted" },
            })
          ).status,
          200,
        );
        assert.equal(
          (
            await request(`/matches/${game.id}/requests`, {
              method: "POST",
              cookie: d.cookie,
              body: {},
            })
          ).status,
          409,
        );
        const filled = (await request(`/matches/${game.id}`)).data;
        assert.equal(filled.playerCount, 3);
        assert.equal(filled.positions.find((p) => p.id === goalie).filled, 1);
        const pendingId =
          joins[decisions.findIndex((r) => r.status === 409)].data.id;
        assert.equal(
          (
            await request(`/matches/${game.id}/status`, {
              method: "PATCH",
              cookie: b.cookie,
              body: { status: "cancelled" },
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await request(`/matches/${game.id}/status`, {
              method: "PATCH",
              cookie: host.cookie,
              body: { status: "completed" },
            })
          ).status,
          400,
        );
        assert.equal(
          (
            await request(`/matches/${game.id}/status`, {
              method: "PATCH",
              cookie: host.cookie,
              body: { status: "cancelled" },
            })
          ).status,
          200,
        );
        const requests = (
          await request(`/matches/${game.id}/requests`, { cookie: host.cookie })
        ).data;
        assert.equal(
          requests.find((r) => r.id === pendingId).status,
          "cancelled",
        );
        assert.equal(
          (
            await request(`/matches/${game.id}/requests`, {
              method: "POST",
              cookie: d.cookie,
              body: {},
            })
          ).status,
          409,
        );
        assert.equal(
          (await request("/matches")).data.items.some((m) => m.id === game.id),
          false,
        );
      },
    );
    await t.test(
      "started matches reject new joins; hosts can mark them completed",
      async () => {
        await db.query(
          "UPDATE matches SET \"startsAt\" = now() - interval '1 minute' WHERE id = $1",
          [match.id],
        );
        assert.equal(
          (
            await request(`/matches/${match.id}/requests`, {
              method: "POST",
              cookie: c.cookie,
              body: {},
            })
          ).status,
          409,
        );
        assert.equal(
          (
            await request(`/matches/${match.id}/status`, {
              method: "PATCH",
              cookie: host.cookie,
              body: { status: "completed" },
            })
          ).status,
          200,
        );
        assert.equal(
          (await request(`/matches/${match.id}`)).data.status,
          "completed",
        );
      },
    );
    await t.test(
      "OTP and password reset revoke existing sessions",
      async () => {
        const phoneNumber = "0900000199";
        const unavailable = await requestCode("0900000198");
        assert.equal(unavailable.status, 503);
        assert.match(unavailable.data.message, /Không gửi được SMS/);
        assert.equal(
          (
            await request("/auth/code", {
              method: "POST",
              body: { phoneNumber },
            })
          ).status,
          200,
        );
        const options = {
          method: "POST",
          body: {
            phoneNumber,
            name: "Kiểm thử OTP",
            password: "TestTeam2026!",
            code: "123456",
          },
        };
        assert.equal((await request("/auth/register", options)).status, 400);
        const account = await register(phoneNumber, options.body.name, {
          age: 24,
          gender: "male",
          level: "intermediate",
          preferredPositions: ["MF", "FW"],
        });
        assert.equal(account.data.age, 24);
        assert.equal(account.data.gender, "male");
        assert.equal(account.data.level, "intermediate");
        assert.deepEqual(account.data.preferredPositions, ["MF", "FW"]);
        const password = "NewTestTeam2026!";
        const reset = (code) =>
          request("/auth/reset", {
            method: "POST",
            body: { phoneNumber, code, password },
          });
        assert.equal((await reset(validCode)).status, 400);
        assert.equal((await requestCode(phoneNumber)).status, 200);
        assert.equal(
          (
            await request("/auth/reset", {
              method: "POST",
              body: { phoneNumber, code: validCode, password },
            })
          ).status,
          200,
        );
        assert.equal(
          (await request("/auth/me", { cookie: account.cookie })).status,
          401,
        );
        assert.equal(
          (
            await request("/auth/login", {
              method: "POST",
              body: { phoneNumber, password },
            })
          ).status,
          200,
        );
      },
    );
    await t.test("Cần Thơ scope, notifications and moderation", async () => {
      const created = await request("/matches", {
        cookie: host.cookie,
        method: "POST",
        body: matchBody({ title: "Kèo kiểm thử thông báo" }),
      });
      assert.equal(created.status, 201);
      assert.equal(created.data.city, "Cần Thơ");
      const id = created.data.id;
      const path = "/matches/" + id;
      await db.query("UPDATE matches SET city = 'Hà Nội' WHERE id = $1", [id]);
      assert.equal((await request(path)).status, 404);
      assert.equal(
        (await request("/matches?q=kiểm thử thông báo")).data.total,
        0,
      );
      await db.query("UPDATE matches SET city = 'Cần Thơ' WHERE id = $1", [id]);
      const joined = await request(path + "/requests", {
        cookie: a.cookie,
        method: "POST",
        body: {},
      });
      assert.equal(joined.status, 201);
      const revised = editBody(created.data);
      revised.startsAt = new Date(Date.now() + 172800000).toISOString();
      assert.equal(
        (
          await request(path, {
            method: "PATCH",
            cookie: host.cookie,
            body: revised,
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await request(path + "/requests/" + joined.data.id, {
            method: "PATCH",
            cookie: host.cookie,
            body: { status: "accepted" },
          })
        ).status,
        200,
      );
      const inbox = await request("/notifications", { cookie: a.cookie });
      const notices = inbox.data.filter((notice) => notice.matchId === id);
      assert.deepEqual(
        new Set(notices.map((notice) => notice.event)),
        new Set(["accepted", "rescheduled"]),
      );
      const read = "/notifications/" + notices[0].id + "/read";
      await request(read, { method: "PATCH", cookie: b.cookie });
      assert.equal(
        (await request("/notifications", { cookie: a.cookie })).data.find(
          (notice) => notice.id === notices[0].id,
        ).readAt,
        null,
      );
      assert.equal(
        (await request(read, { method: "PATCH", cookie: a.cookie })).status,
        204,
      );
      assert.ok(
        (await request("/notifications", { cookie: a.cookie })).data.find(
          (notice) => notice.id === notices[0].id,
        ).readAt,
      );
      assert.equal(
        (
          await request(path + "/report", {
            method: "POST",
            cookie: a.cookie,
            body: { reason: "Địa điểm cần xác minh." },
          })
        ).status,
        204,
      );
      assert.equal(
        (await request("/moderation/reports", { cookie: a.cookie })).status,
        403,
      );
      await db.query("UPDATE users SET moderator = true WHERE id = $1", [
        host.data.id,
      ]);
      const reviews = await request("/moderation/reports", {
        cookie: host.cookie,
      });
      const report = reviews.data.find((item) => item.matchId === id);
      assert.ok(report);
      assert.equal(
        (
          await request("/moderation/reports/" + report.id, {
            method: "PATCH",
            cookie: host.cookie,
            body: { status: "hidden" },
          })
        ).status,
        204,
      );
      assert.equal((await request(path)).status, 404);
      assert.ok(
        (await request("/notifications", { cookie: a.cookie })).data.some(
          (notice) => notice.matchId === id && notice.event === "moderated",
        ),
      );
    });
    await t.test(
      "three concurrent pending requests, timed withdrawal, private contact and reputation",
      async () => {
        const player = await register("0900000130", "Người chơi uy tín");
        const create = async (index) => {
          const result = await request("/matches", {
            method: "POST",
            cookie: host.cookie,
            body: matchBody({ title: "Kèo giới hạn chờ " + index }),
          });
          assert.equal(result.status, 201);
          return "/matches/" + result.data.id;
        };
        const paths = await Promise.all([1, 2, 3, 4].map(create));
        const join = (path) =>
          request(path + "/requests", {
            method: "POST",
            cookie: player.cookie,
            body: {},
          });
        const results = await Promise.all(paths.map(join));
        assert.deepEqual(
          results.map((result) => result.status).sort(),
          [201, 201, 201, 409],
        );
        const index = results.findIndex((result) => result.status === 201);
        const blocked = results.findIndex((result) => result.status === 409);
        const path = paths[index];
        const requestId = results[index].data.id;
        assert.ok(
          new Date(results[index].data.withdrawAvailableAt).getTime() >
            Date.now(),
        );
        const withdraw = () =>
          request(path + "/requests/me", {
            method: "DELETE",
            cookie: player.cookie,
          });
        assert.equal((await withdraw()).status, 409);
        await db.query(
          "UPDATE join_requests SET \"updatedAt\" = now() - interval '61 minutes' WHERE id = $1",
          [requestId],
        );
        assert.equal((await withdraw()).status, 200);
        const retry = await join(path);
        assert.equal(retry.status, 201);
        assert.ok(
          new Date(retry.data.withdrawAvailableAt).getTime() > Date.now(),
        );
        assert.equal((await withdraw()).status, 409);
        assert.equal((await join(paths[blocked])).status, 409);
        assert.equal((await request(path + "/contact")).status, 401);
        assert.equal(
          (await request(path + "/contact", { cookie: player.cookie })).data
            .phoneNumber,
          "+84900000100",
        );
        assert.equal("phoneNumber" in (await request(path)).data.host, false);
        const rate = (cookie, targetId, score) =>
          request(path + "/ratings", {
            method: "POST",
            cookie,
            body: { targetId, score },
          });
        assert.equal((await rate(player.cookie, host.data.id, 4)).status, 409);
        assert.equal(
          (
            await request(path + "/requests/" + requestId, {
              method: "PATCH",
              cookie: host.cookie,
              body: { status: "accepted" },
            })
          ).status,
          200,
        );
        assert.equal((await join(paths[blocked])).status, 201);
        await db.query(
          "UPDATE matches SET \"startsAt\" = now() - interval '2 hours' WHERE id = $1",
          [path.split("/").at(-1)],
        );
        assert.equal(
          (
            await request(path + "/status", {
              method: "PATCH",
              cookie: host.cookie,
              body: { status: "completed" },
            })
          ).status,
          200,
        );
        assert.equal(
          (await rate(player.cookie, player.data.id, 5)).status,
          400,
        );
        assert.equal((await rate(b.cookie, host.data.id, 1)).status, 403);
        assert.equal((await rate(player.cookie, host.data.id, 6)).status, 400);
        assert.equal((await rate(player.cookie, host.data.id, 4)).status, 201);
        assert.equal((await rate(player.cookie, host.data.id, 2)).status, 409);
        assert.equal((await rate(host.cookie, player.data.id, 5)).status, 201);
        const detail = await request(path);
        assert.deepEqual(detail.data.host.reputation, { average: 4, count: 1 });
        assert.deepEqual(
          detail.data.participants.find((user) => user.id === player.data.id)
            .reputation,
          { average: 5, count: 1 },
        );
      },
    );
    await t.test(
      "login throttling also covers route casing and trailing slashes",
      async () => {
        const options = {
          method: "POST",
          body: { phoneNumber: "0900000100", password: "wrong-password" },
        };
        assert.equal((await request("/AUTH/login/", options)).status, 401);
        let last;
        for (let i = 0; i < 31; i++)
          last = await request("/AUTH/login/", options);
        assert.equal(last.status, 429);
      },
    );
    await t.test(
      "migrations can be reverted and reapplied in the isolated test database",
      async () => {
        await db.query(
          "UPDATE users SET email = id::text || '@test.invalid' WHERE email IS NULL",
        );
        for (let i = 0; i < db.migrations.length; i++)
          await db.undoLastMigration();
        assert.equal(
          (await db.query("SELECT to_regclass('public.users') AS table"))[0]
            .table,
          null,
        );
        await db.runMigrations();
        assert.equal(
          (await db.query("SELECT count(*)::int AS total FROM users"))[0].total,
          0,
        );
      },
    );
  },
);
