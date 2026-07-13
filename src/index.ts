import { createApp } from "./app";

const port = process.env.PORT ?? 8080;
const signingSecret = process.env.MACRO_WEBHOOK_SIGNING_SECRET;

if (!signingSecret) {
	throw new Error("MACRO_WEBHOOK_SIGNING_SECRET must be configured");
}

const app = createApp({ signingSecret });

Bun.serve({
	port,
	fetch: app.fetch,
});

console.log(`Listening on port ${port}`);
