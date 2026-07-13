import { app } from "./app";

const port = process.env.PORT ?? 8080;

Bun.serve({
	port,
	fetch: app.fetch,
});

console.log(`Listening on port ${port}`);
