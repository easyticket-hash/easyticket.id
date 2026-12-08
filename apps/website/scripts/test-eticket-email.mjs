import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { webcrypto, createHmac } from "node:crypto";

const source = fs.readFileSync("lib/eticket-email.ts", "utf8").replace(/^import .*;\n/gm, "");
const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });
const secret = "local-only-test-shared-secret";
let request;
let qrInput;
const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]).toString("base64");
const context = {
  exports: {},
  env: { ETICKET_VPS_SHARED_SECRET: secret },
  crypto: webcrypto,
  TextEncoder,
  AbortSignal,
  QRCode: { toDataURL: async (url) => { qrInput = url; return `data:image/png;base64,${png}`; } },
  fetch: async (url, options) => {
    request = { url, options };
    return Response.json({ ok: true, status: "accepted", messageId: "re_test_message_123" }, { status: 200 });
  },
};
vm.runInNewContext(compiled, context);

const result = await context.exports.sendEticketEmail({
  orderCode: "ETORDERTEST123",
  buyerName: "Buyer <script>alert(1)</script>",
  buyerEmail: "buyer@example.invalid",
  destinationName: "Asia Heritage",
  visitDate: "2026-10-31",
  total: 50000,
  tickets: [{ code: "ET-0123456789ABCDEF", name: "Tiket Dewasa" }],
  siteOrigin: "https://easyticket-explore-book.khairani0894.chatgpt.site",
  attemptKey: "attempt-1",
});

assert.deepEqual(JSON.parse(JSON.stringify(result)), { status: "accepted", messageId: "re_test_message_123" });
assert.equal(request.url, "https://api.easyticket.id/api/eticket/send");
const raw = request.options.body;
const timestamp = request.options.headers["X-EasyTicket-Timestamp"];
const expected = createHmac("sha256", secret).update(`${timestamp}.${raw}`).digest("hex");
assert.equal(request.options.headers["X-EasyTicket-Signature"], expected);
const payload = JSON.parse(raw);
assert.equal(payload.buyerEmail, "buyer@example.invalid");
assert.equal(payload.paymentStatus, "simulation_completed");
assert.equal(payload.simulated, true);
assert.equal(payload.tickets[0].url, `${payload.siteOrigin}/e-ticket/ET-0123456789ABCDEF/`);
assert.equal(qrInput, payload.tickets[0].url);
assert.equal(payload.tickets[0].qrPngBase64, png);

context.env = {};
assert.deepEqual(JSON.parse(JSON.stringify(await context.exports.sendEticketEmail({}))), { status: "not_configured" });
console.log("PASS: Site server signs the exact order payload, uses the private VPS endpoint, and sends only the existing e-ticket URL/QR data");
