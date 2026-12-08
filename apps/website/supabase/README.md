# EasyTicket checkout OTP RPC

The destination page calls `public.handle_otp_request` with the browser-safe Supabase URL and anon/publishable key. It calls the four-argument RPC signature with explicit nullable unused parameters: `{ action: "request", input_email, input_code: null, input_token: null }`, `{ action: "verify", input_email, input_code, input_token: null }`, and server-side `{ action: "consume", input_email, input_code: null, input_token }`. This avoids PostgREST overload ambiguity when both the three- and four-argument function signatures exist.

The checkout server calls the same RPC with `{ action: "consume", input_email, input_code: null, input_token }` and creates the booking only when the function returns `{ valid: true }`. The OTP table must remain inaccessible directly to `anon` and `authenticated`; grant only the RPC execution the function needs.

Configure `SUPABASE_URL` and `SUPABASE_ANON_KEY` as public runtime values for the Site. They are emitted into the customer page and also used by the checkout server to call the RPC. No Supabase secret/service-role key belongs in the Site. Until both values are set, the existing server-side OTP flow remains available as a fallback.
