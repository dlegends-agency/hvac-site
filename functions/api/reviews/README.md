# functions/api/reviews

## Overview
Sends contractors' review requests and customer campaigns. Database: `supabase/update-2026-12-07-review-requests.sql`. Wording and
Twilio: [`../../_lib/outbound.ts`](../../_lib/outbound.ts). Review link in messages: `functions/r/[token].ts`.

## Interface
- `POST /api/reviews/send` with `X-Notify-Secret`: sends up to 20 due messages. Returns `{ sent, failed, more }`.
- `GET /api/reviews/send`: `{ email, sms }`, which channels are configured.

## Settings
`NOTIFY_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`; email: `RESEND_API_KEY`, `NOTIFY_FROM_EMAIL`; texts: `TWILIO_ACCOUNT_SID`,
`TWILIO_AUTH_TOKEN`, `TWILIO_FROM` (number or Messaging Service SID). Monthly limits: `message_limit()` in the SQL file.

## Verification
- `npm run test:reviews`, `node supabase/tests/reviewrequests.test.mjs`
