import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { handleEticketRequest } from "../vps/eticket-handler.mjs";

const secret = "local-only-test-shared-secret";
const siteOrigin = "https://easyticket-explore-book.khairani0894.chatgpt.site";
const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, ...Array(32).fill(7)]).toString("base64");
const baseBody = {
  simulated: true,
  paymentStatus: "simulation_completed",
  orderCode: "ETORDERTEST123",
  buyerName: "Buyer <script>alert(1)</script>",
  buyerEmail: "buyer@example.invalid",
  destinationName: "Asia Heritage",
  visitDate: "2026-10-31",
  total: 50000,
  siteOrigin,
  attemptKey: "attempt-1",
  tickets: [{ code: "ET-0123456789ABCDEF", name: "Tiket Dewasa", url: `${siteOrigin}/e-ticket/ET-0123456789ABCDEF/`, qrPngBase64: png }],
};
const env = {
  ETICKET_VPS_SHARED_SECRET: secret,
  RESEND_API_KEY: "local-only-dummy-resend-key",
  ETICKET_FROM_EMAIL: "EasyTicket <tickets@example.invalid>",
  ETICKET_SITE_ORIGIN: siteOrigin,
};

function signedRequest(payload, timestamp = String(Date.now())) {
  const body = JSON.stringify(payload);
  const signature = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return new Request("https://api.easyticket.id/api/eticket/send", {
    method: "POST",
    headers: { "content-type": "application/json", "x-easyticket-timestamp": timestamp, "x-easyticket-signature": signature },
    body,
  });
}

let resendRequest;
const sendMock = async (url, options) => {
  resendRequest = { url, options };
  return Response.json({ id: "re_test_message_123" }, { status: 200 });
};
const response = await handleEticketRequest(signedRequest(baseBody), env, sendMock);
assert.equal(response.status, 200);
assert.deepEqual(await response.json(), { ok: true, status: "accepted", messageId: "re_test_message_123" });
assert.equal(resendRequest.url, "https://api.resend.com/emails");
assert.equal(resendRequest.options.headers["Idempotency-Key"], "easyticket-eticket-ETORDERTEST123-attempt-1");
const email = JSON.parse(resendRequest.options.body);
assert.equal(email.to[0], baseBody.buyerEmail);
assert.match(email.html, /TIKET SIMULASI — BUKAN BUKTI PEMBAYARAN/);
assert.match(email.html, /Asia Heritage/);
assert.match(email.html, /ETORDERTEST123/);
assert.match(email.html, /Rp 50\.000/);
assert.match(email.html, /cid:easyticket-qr-1/);
assert.match(email.text, /\/e-ticket\/ET-0123456789ABCDEF\//);
assert.equal(email.attachments[0].content, png);
assert.ok(!email.html.includes("<script>alert(1)</script>"));

const unauthorized = await handleEticketRequest(new Request("https://api.easyticket.id/api/eticket/send", { method: "POST", body: JSON.stringify(baseBody) }), env, sendMock);
assert.equal(unauthorized.status, 401);
const oldTimestamp = await handleEticketRequest(signedRequest(baseBody, String(Date.now() - 6 * 60 * 1000)), env, sendMock);
assert.equal(oldTimestamp.status, 401);
const paid = await handleEticketRequest(signedRequest({ ...baseBody, paymentStatus: "paid" }), env, sendMock);
assert.equal(paid.status, 400);
const wrongOrigin = await handleEticketRequest(signedRequest({ ...baseBody, siteOrigin: "https://attacker.example" }), env, sendMock);
assert.equal(wrongOrigin.status, 400);
const noConfig = await handleEticketRequest(signedRequest(baseBody), { ...env, RESEND_API_KEY: "" }, sendMock);
assert.equal(noConfig.status, 503);
console.log("PASS: VPS HMAC/time-window authentication, strict simulation/order validation, Resend idempotency, QR attachment, and hostile-payload rejection");
