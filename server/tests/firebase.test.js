import { describe, expect, it, vi } from "vitest";
import { generateKeyPairSync } from "node:crypto";

// Everything else mocks Firebase; this file exercises the real Admin SDK wiring so a
// breaking SDK upgrade (like v14 dropping admin.apps) fails here instead of in production.
vi.unmock("../config/firebase.js");

describe("firebase admin wiring (real SDK, no network)", () => {
	it("initialises from a base64 service account and rejects malformed tokens", async () => {
		const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
		const serviceAccount = {
			type: "service_account",
			project_id: "prepbuddy-test",
			client_email: "firebase-adminsdk-test@prepbuddy-test.iam.gserviceaccount.com",
			private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
		};

		vi.resetModules();
		process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 = Buffer.from(JSON.stringify(serviceAccount)).toString("base64");
		try {
			const firebase = await import("../config/firebase.js");
			expect(firebase.isFirebaseReady()).toBe(false);
			expect(firebase.initFirebase()).toBe(true);
			expect(firebase.isFirebaseReady()).toBe(true);
			expect(firebase.initFirebase()).toBe(true); // idempotent
			await expect(firebase.verifyIdToken("not-a-jwt")).rejects.toThrow();
		} finally {
			process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 = "";
		}
	});

	it("gives a clear error for an invalid service account", async () => {
		vi.resetModules();
		process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 = Buffer.from("{not json").toString("base64");
		try {
			const { initFirebase, isFirebaseReady } = await import("../config/firebase.js");
			if (!isFirebaseReady()) expect(() => initFirebase()).toThrow(/FIREBASE_SERVICE_ACCOUNT_BASE64/);
		} finally {
			process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 = "";
		}
	});
});
