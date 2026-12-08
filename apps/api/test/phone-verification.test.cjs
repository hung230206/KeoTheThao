const assert = require("node:assert/strict");
const { test } = require("node:test");
const { PhoneVerification } = require("../dist/auth/phone-verification");

test("SMS endpoints need Verify credentials even with the old development flag", async () => {
  const originalEnv = process.env;
  process.env = {
    ...originalEnv,
    NODE_ENV: "development",
    LOCAL_SMS_TEST: "true",
  };
  delete process.env.TWILIO_VERIFY_SERVICE;
  try {
    const verify = new PhoneVerification();
    const isUnavailable = (err) =>
      err.getStatus() === 503 && /chưa được cấu hình/.test(err.message);
    await assert.rejects(verify.send("+84900000001"), isUnavailable);
    await assert.rejects(verify.check("+84900000001", "123456"), isUnavailable);
    process.env.NODE_ENV = "production";
    assert.throws(() => new PhoneVerification(), /Production requires/);
  } finally {
    process.env = originalEnv;
  }
});

test("Verify receives the phone and OTP and only approves the approved response", async (t) => {
  const originalEnv = process.env;
  process.env = { ...originalEnv, NODE_ENV: "development" };
  t.after(() => {
    process.env = originalEnv;
  });
  process.env.TWILIO_VERIFY_SERVICE = "VA" + "1".repeat(32);
  process.env.TWILIO_API_KEY = "SK" + "2".repeat(32);
  process.env.TWILIO_API_SECRET = "test-secret";
  let approved = false;
  const transport = t.mock.method(
    globalThis,
    "fetch",
    async (_url, options) =>
      new Response(
        JSON.stringify({ status: approved ? "approved" : "pending" }),
      ),
  );
  const verify = new PhoneVerification();
  await verify.send("+84900000001");
  assert.match(transport.mock.calls[0].arguments[0], /\/Verifications$/);
  assert.equal(transport.mock.calls[0].arguments[1].body.get("Channel"), "sms");
  assert.equal(await verify.check("+84900000001", "123456"), false);
  assert.match(transport.mock.calls[1].arguments[0], /\/VerificationCheck$/);
  assert.equal(
    transport.mock.calls[1].arguments[1].body.get("To"),
    "+84900000001",
  );
  assert.equal(transport.mock.calls[1].arguments[1].body.get("Code"), "123456");
  approved = true;
  assert.equal(await verify.check("+84900000001", "987654"), true);
});
