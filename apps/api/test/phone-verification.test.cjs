const assert = require("node:assert/strict");
const { test } = require("node:test");
const { PhoneVerification } = require("../dist/auth/phone-verification");

test("production uses SMS verification even when the local demo flag is set", async (t) => {
  process.env.NODE_ENV = "production";
  process.env.LOCAL_SMS_TEST = "true";
  delete process.env.TWILIO_VERIFY_SERVICE;
  assert.throws(() => new PhoneVerification(), /Production requires/);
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
  approved = true;
  assert.equal(await verify.check("+84900000001", "987654"), true);
});
