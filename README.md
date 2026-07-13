# Bun + Hono webhook service

A small webhook receiver for Fly.io that verifies Macro's HMAC-SHA256 webhook signatures before accepting or logging payloads.

## Run locally

```sh
bun install
cp .env.example .env
# Replace whsec_replace_me with the secret assigned to the Macro webhook.
bun run dev
```

Bun loads `.env` automatically. The server requires `MACRO_WEBHOOK_SIGNING_SECRET` and listens on `PORT` when set, or port `8080` by default. The signing secret must be provisioned to this receiver out of band.

```sh
curl http://localhost:8080/health

body='{"event":"example.created","id":123}'
timestamp="$(date +%s)"
signature="$(BODY="$body" TIMESTAMP="$timestamp" bun -e 'import { createHmac } from "node:crypto"; console.log("v1=" + createHmac("sha256", process.env.MACRO_WEBHOOK_SIGNING_SECRET).update(`${process.env.TIMESTAMP}.${process.env.BODY}`).digest("hex"))')"

curl -X POST http://localhost:8080/webhook \
  -H 'content-type: application/json' \
  -H "x-macro-timestamp: $timestamp" \
  -H "x-macro-signature: $signature" \
  -d "$body"
```

The endpoint computes HMAC-SHA256 over the exact raw bytes `<X-Macro-Timestamp>.<request-body>`, compares the result to `X-Macro-Signature: v1=<hex digest>` using a timing-safe comparison, and rejects timestamps more than five minutes from the current time. Missing, stale, malformed, or invalid signatures receive HTTP `401` and are not logged. Verified webhooks are written to stdout; signature and custom-header values are redacted. A verified request receives `{"received":true}`.

## Deploy to Fly.io

Fly app names are globally unique. Change `app` in `fly.toml` if the included name is unavailable. Store the Macro webhook signing secret with Fly rather than putting it in `fly.toml`, then deploy:

```sh
fly auth login
fly launch --copy-config --no-deploy
fly secrets set MACRO_WEBHOOK_SIGNING_SECRET='whsec_replace_me'
fly deploy
```

View webhook output with:

```sh
fly logs
```
