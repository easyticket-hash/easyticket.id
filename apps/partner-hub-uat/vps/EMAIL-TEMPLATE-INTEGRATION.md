# EasyTicket transactional email branding

`easyticket-email-templates.mjs` provides branded Resend payloads for the existing VPS email routes. The shared template uses the EasyTicket “E” mark, a responsive white card, purple brand styling, and a useful footer.

## OTP routes

The customer checkout, merchant registration, and affiliate registration OTPs are sent by the VPS route `POST /api/otp/request`. Keep OTP generation, purpose checks, expiry, rate limits, verification, and database behavior exactly as they are. In the existing OTP request handler, after it generates the OTP and determines the current purpose and expiry, import the helper:

```js
import { renderOtpEmail } from "./easyticket-email-templates.mjs";
```

Use its return value as the Resend message fields:

```js
const email = renderOtpEmail({ code, purpose, expiresMinutes, siteOrigin: process.env.ETICKET_SITE_ORIGIN });
await resend.emails.send({ from, to: [emailAddress], ...email });
```

`purpose` accepts `checkout`, `merchant_registration`, or `affiliate_registration`. Use the expiry already enforced by that route; do not change it to match a display string.

## E-ticket route

In the existing authenticated `POST /api/eticket/send` handler, after signature validation and payload validation, import `renderEticketEmail` and replace only the HTML/text/attachment rendering:

```js
import { renderEticketEmail } from "./easyticket-email-templates.mjs";

const email = renderEticketEmail({ ...body, siteOrigin: process.env.ETICKET_SITE_ORIGIN });
await resend.emails.send({ from, to: [body.buyerEmail], ...email, idempotencyKey });
```

Keep the existing HMAC authentication, payload validation, fixed sender, simulation label, QR ticket content, idempotency, and rate limit. This template does not create or send a payment QR.

## Apply

Copy `easyticket-email-templates.mjs` to the VPS API project, import it from the existing OTP and e-ticket handlers, restart the API service, then test checkout, merchant registration, affiliate registration, and a simulated e-ticket. The Site deployment alone cannot change email HTML rendered inside the VPS API.
