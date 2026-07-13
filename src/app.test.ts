import { describe, expect, test } from "bun:test";
import { app } from "./app";

describe("webhook service", () => {
	test("reports its health", async () => {
		const response = await app.request("/health");

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ status: "ok" });
	});

	test("accepts a webhook", async () => {
		const response = await app.request("/webhook", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ event: "example.created" }),
		});

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ received: true });
	});
});
