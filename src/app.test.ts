import { createHmac } from "node:crypto";
import { describe, expect, test } from "bun:test";
import { createApp } from "./app";

const SIGNING_SECRET = "whsec_test_secret";
const NOW_SECONDS = 1_783_699_200;

function signedHeaders(
	body: string,
	timestamp = NOW_SECONDS.toString(),
	secret = SIGNING_SECRET,
) {
	const signature = createHmac("sha256", secret)
		.update(`${timestamp}.${body}`)
		.digest("hex");

	return {
		"content-type": "application/json",
		"x-macro-signature": `v1=${signature}`,
		"x-macro-timestamp": timestamp,
	};
}

function testApp() {
	return createApp({
		signingSecret: SIGNING_SECRET,
		nowSeconds: () => NOW_SECONDS,
	});
}

describe("webhook service", () => {
	test("requires a signing secret", () => {
		expect(() => createApp({ signingSecret: "" })).toThrow(
			"MACRO_WEBHOOK_SIGNING_SECRET must be configured",
		);
	});

	test("reports its health", async () => {
		const response = await testApp().request("/health");

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ status: "ok" });
	});

	test("accepts a webhook with a valid Macro signature", async () => {
		const body = '{"event":"example.created"}';
		const response = await testApp().request("/webhook", {
			method: "POST",
			headers: signedHeaders(body),
			body,
		});

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ received: true });
	});

	test("matches Macro's signing contract", async () => {
		const body = '{"event":"webhook.validation.test"}';
		const app = createApp({
			signingSecret: "secret",
			nowSeconds: () => 123,
		});
		const response = await app.request("/webhook", {
			method: "POST",
			headers: {
				"content-type": "application/json",
				"x-macro-timestamp": "123",
				"x-macro-signature":
					"v1=5837022b9dec7b19dc354f820eeac2a9d4935737b6686363613a5e691095b8e5",
			},
			body,
		});

		expect(response.status).toBe(200);
	});

	test("rejects a signature created for a different body", async () => {
		const signedBody = '{"event":"example.created"}';
		const response = await testApp().request("/webhook", {
			method: "POST",
			headers: signedHeaders(signedBody),
			body: '{"event":"example.deleted"}',
		});

		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({
			received: false,
			error: "invalid webhook signature",
		});
	});

	test("rejects a signature created with a different secret", async () => {
		const body = '{"event":"example.created"}';
		const response = await testApp().request("/webhook", {
			method: "POST",
			headers: signedHeaders(body, NOW_SECONDS.toString(), "wrong-secret"),
			body,
		});

		expect(response.status).toBe(401);
	});

	test("rejects missing or malformed signature headers", async () => {
		const body = '{"event":"example.created"}';
		const app = testApp();
		const requests: Array<Record<string, string>> = [
			{ "content-type": "application/json" },
			{
				"content-type": "application/json",
				"x-macro-timestamp": NOW_SECONDS.toString(),
				"x-macro-signature": "v1=not-hex",
			},
			{
				...signedHeaders(body),
				"x-macro-timestamp": "not-a-timestamp",
			},
		];

		for (const headers of requests) {
			const response = await app.request("/webhook", {
				method: "POST",
				headers,
				body,
			});
			expect(response.status).toBe(401);
		}
	});

	test("rejects timestamps outside the five-minute replay window", async () => {
		const body = '{"event":"example.created"}';
		for (const timestamp of [NOW_SECONDS - 301, NOW_SECONDS + 301]) {
			const response = await testApp().request("/webhook", {
				method: "POST",
				headers: signedHeaders(body, timestamp.toString()),
				body,
			});

			expect(response.status).toBe(401);
		}
	});
});
