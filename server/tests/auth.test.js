import { describe, expect, it } from "vitest";
import request from "supertest";
import { auth, makeApp } from "./helpers.js";
import User from "../models/UserModel.js";

describe("authentication", () => {
	const app = makeApp();

	it.each([
		["GET", "/api/interview"],
		["POST", "/api/interview/setup"],
		["GET", "/api/interview/64b000000000000000000001"],
		["POST", "/api/interview/64b000000000000000000001/answer"],
		["GET", "/api/report"],
		["GET", "/api/report/64b000000000000000000001"],
		["GET", "/api/user/me"],
		["PUT", "/api/user/me"],
		["GET", "/api/user/me/resume"],
		["POST", "/api/auth/login"],
	])("%s %s rejects requests without a token", async (method, url) => {
		const res = await request(app)[method.toLowerCase()](url);
		expect(res.status).toBe(401);
	});

	it("rejects an invalid token", async () => {
		const res = await request(app).get("/api/user/me").set("Authorization", "Bearer forged");
		expect(res.status).toBe(401);
		expect(res.body.error).toMatch(/invalid or expired/i);
	});

	it("rejects a malformed Authorization header", async () => {
		const res = await request(app).get("/api/user/me").set("Authorization", "valid-alice");
		expect(res.status).toBe(401);
	});

	it("does not accept the token as a query parameter", async () => {
		const res = await request(app).get("/api/user/me/resume?token=valid-alice");
		expect(res.status).toBe(401);
	});

	it("login creates the user once and is idempotent", async () => {
		const first = await request(app).post("/api/auth/login").set(auth("alice"));
		const second = await request(app).post("/api/auth/register").set(auth("alice"));
		expect(first.status).toBe(200);
		expect(second.status).toBe(200);
		expect(first.body.user.id).toBe(second.body.user.id);
		expect(await User.countDocuments()).toBe(1);
	});

	it("concurrent first logins do not create duplicate users", async () => {
		await Promise.all(Array.from({ length: 5 }, () => request(app).post("/api/auth/login").set(auth("bob"))));
		expect(await User.countDocuments({ firebase_user_id: "bob" })).toBe(1);
	});

	it("does not leak internal fields in the user payload", async () => {
		const res = await request(app).get("/api/user/me").set(auth("carol"));
		expect(res.status).toBe(200);
		expect(res.body).not.toHaveProperty("firebase_user_id");
		expect(res.body).not.toHaveProperty("resume_public_id");
	});
});
