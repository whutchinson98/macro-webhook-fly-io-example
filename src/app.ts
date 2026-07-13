import { Hono } from "hono";

export const app = new Hono();

app.get("/health", (context) => {
	return context.json({ status: "ok" });
});

app.post("/webhook", async (context) => {
	const bodyText = await context.req.text();
	const contentType = context.req.header("content-type") ?? "";

	let body: unknown = bodyText || null;
	if (bodyText && contentType.includes("application/json")) {
		try {
			body = JSON.parse(bodyText);
		} catch {
			// Keep malformed JSON as text so the complete webhook is still logged.
		}
	}

	const requestDetails = {
		receivedAt: new Date().toISOString(),
		method: context.req.method,
		url: context.req.url,
		headers: Object.fromEntries(context.req.raw.headers.entries()),
		body,
	};

	console.log("Webhook received:\n", JSON.stringify(requestDetails, null, 2));

	return context.json({ received: true });
});
