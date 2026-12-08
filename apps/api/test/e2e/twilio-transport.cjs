// Preloaded only by the HTTP test subprocess.
const otp = "902631";
const pending = new Set();
const realFetch = globalThis.fetch;

globalThis.fetch = async (input, options) => {
  const url = new URL(input);
  if (url.origin !== "https://verify.twilio.com")
    return realFetch(input, options);

  const number = options.body.get("To");
  if (number === "+84900000198") return new Response(null, { status: 503 });

  const action = url.pathname.split("/").at(-1);
  if (action === "Verifications" && options.body.get("Channel") === "sms") {
    pending.add(number);
    return Response.json({ status: "pending" }, { status: 201 });
  }
  if (action === "VerificationCheck") {
    if (!pending.has(number)) return new Response(null, { status: 404 });
    if (options.body.get("Code") !== otp)
      return Response.json({ status: "pending" });
    pending.delete(number);
    return Response.json({ status: "approved" });
  }
  throw new Error(`Unexpected Verify test request: ${url.pathname}`);
};
