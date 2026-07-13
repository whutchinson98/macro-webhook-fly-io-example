# Bun + Hono webhook service

A small webhook receiver for Fly.io.

## Run locally

```sh
bun install
bun run dev
```

The server listens on `PORT` when set, or port `8080` by default.

```sh
curl http://localhost:8080/health

curl -X POST http://localhost:8080/webhook \
  -H 'content-type: application/json' \
  -H 'x-example: hello' \
  -d '{"event":"example.created","id":123}'
```

Each webhook is written to stdout with its timestamp, method, URL, headers, and body. The endpoint replies with `{"received":true}`.

## Deploy to Fly.io

Fly app names are globally unique. Change `app` in `fly.toml` if the included name is unavailable. Store production credentials with `fly secrets set` rather than putting them in `fly.toml`, then run:

```sh
fly auth login
fly launch --copy-config --no-deploy
fly deploy
```

View webhook output with:

```sh
fly logs
```
