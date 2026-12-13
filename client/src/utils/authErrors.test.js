import { describe, expect, it } from "vitest";
import { authErrorMessage, needsEmailVerification } from "./authErrors";

describe("authErrorMessage", () => {
	it("never reveals whether an email has an account", () => {
		const wrongPassword = authErrorMessage({ code: "auth/wrong-password" });
		const noUser = authErrorMessage({ code: "auth/user-not-found" });
		const invalid = authErrorMessage({ code: "auth/invalid-credential" });
		expect(wrongPassword).toBe(noUser);
		expect(noUser).toBe(invalid);
	});

	it("uses the API's message for server errors and a fallback otherwise", () => {
		expect(authErrorMessage({ response: { data: { error: "Too many requests" } } })).toBe("Too many requests");
		expect(authErrorMessage({ code: "ERR_NETWORK" })).toMatch(/reach the server/);
		expect(authErrorMessage(new Error("boom"), "Custom fallback")).toBe("Custom fallback");
	});
});

describe("needsEmailVerification", () => {
	const password = [{ providerId: "password" }];
	it("only applies to unverified email/password accounts", () => {
		expect(needsEmailVerification({ emailVerified: false, providerData: password })).toBe(true);
		expect(needsEmailVerification({ emailVerified: true, providerData: password })).toBe(false);
		expect(needsEmailVerification({ emailVerified: false, providerData: [{ providerId: "google.com" }] })).toBe(false);
		expect(needsEmailVerification(null)).toBe(false);
	});
});
