import { createHmac, timingSafeEqual } from "node:crypto";
import { Hono } from "hono";

const DEFAULT_TIMESTAMP_TOLERANCE_SECONDS = 5 * 60;

type WebhookAppOptions = {
	signingSecret: string;
	nowSeconds?: () => number;
	timestampToleranceSeconds?: number;
};

type MacroWebhookHeaders = {
	signature: string | undefined;
	timestamp: string | undefined;
};

function verifyMacroWebhook(
	rawBody: Buffer,
	headers: MacroWebhookHeaders,
	options: WebhookAppOptions,
): boolean {
	const { signature, timestamp } = headers;
	if (!signature || !timestamp || !/^\d+$/.test(timestamp)) {
		return false;
	}

	const timestampSeconds = Number(timestamp);
	const nowSeconds = options.nowSeconds?.() ?? Math.floor(Date.now() / 1_000);
	const tolerance =
		options.timestampToleranceSeconds ?? DEFAULT_TIMESTAMP_TOLERANCE_SECONDS;
	if (
		!Number.isSafeInteger(timestampSeconds) ||
		Math.abs(nowSeconds - timestampSeconds) > tolerance
	) {
		return false;
	}

	const signatureMatch = /^v1=([a-f\d]{64})$/i.exec(signature);
	if (!signatureMatch) {
		return false;
	}

	const signedPayload = Buffer.concat([
		Buffer.from(timestamp, "utf8"),
		Buffer.from(".", "utf8"),
		rawBody,
	]);
	const expectedSignature = createHmac("sha256", options.signingSecret)
		.update(signedPayload)
		.digest();
	const suppliedSignature = Buffer.from(signatureMatch[1], "hex");

	return (
		expectedSignature.length === suppliedSignature.length &&
		timingSafeEqual(expectedSignature, suppliedSignature)
	);
}

function headersForLogging(headers: Headers): Record<string, string> {
	const safeHeaderNames = new Set([
		"content-length",
		"content-type",
		"user-agent",
		"x-macro-event",
		"x-macro-event-id",
		"x-macro-timestamp",
	]);

	return Object.fromEntries(
		Array.from(headers.entries(), ([name, value]) => [
			name,
			safeHeaderNames.has(name.toLowerCase()) ? value : "[REDACTED]",
		]),
	);
}

export function createApp(options: WebhookAppOptions) {
	if (!options.signingSecret) {
		throw new Error("MACRO_WEBHOOK_SIGNING_SECRET must be configured");
	}

	const app = new Hono();

	app.get("/health", (context) => {
		return context.json({ status: "ok" });
	});

	app.post("/webhook", async (context) => {
		const rawBody = Buffer.from(await context.req.arrayBuffer());
		const isValid = verifyMacroWebhook(
			rawBody,
			{
				signature: context.req.header("x-macro-signature"),
				timestamp: context.req.header("x-macro-timestamp"),
			},
			options,
		);

		if (!isValid) {
			return context.json(
				{ received: false, error: "invalid webhook signature" },
				401,
			);
		}

		const bodyText = rawBody.toString("utf8");
		const contentType = context.req.header("content-type") ?? "";
		let body: unknown = bodyText || null;
		if (bodyText && contentType.includes("application/json")) {
			try {
				body = JSON.parse(bodyText);
			} catch {
				// Keep malformed JSON as text after its signature has been verified.
			}
		}

		const requestDetails = {
			receivedAt: new Date().toISOString(),
			method: context.req.method,
			url: context.req.url,
			headers: headersForLogging(context.req.raw.headers),
			body,
		};

		console.log("Webhook received:\n", JSON.stringify(requestDetails, null, 2));

		return context.json({ received: true });
	});

	return app;
}
