import { afterEach, describe, expect, it } from "vitest";
import request from "supertest";
import { auth, makeApp } from "./helpers.js";
import { setTransporter } from "../routes/contactRoutes.js";

describe("http hardening", () => {
	const app = makeApp();

	it("sets security headers and hides the framework", async () => {
		const res = await request(app).get("/api/health");
		expect(res.headers["x-powered-by"]).toBeUndefined();
		expect(res.headers["x-content-type-options"]).toBe("nosniff");
		expect(res.headers["strict-transport-security"]).toBeDefined();
	});

	it("allows configured origins and refuses others", async () => {
		const ok = await request(app).get("/api/health").set("Origin", "https://prepbuddy.example");
		expect(ok.headers["access-control-allow-origin"]).toBe("https://prepbuddy.example");
		const bad = await request(app).get("/api/health").set("Origin", "https://evil.example");
		expect(bad.headers["access-control-allow-origin"]).toBeUndefined();
	});

	it("reports health with the database state", async () => {
		const res = await request(app).get("/api/health");
		expect(res.status).toBe(200);
		expect(res.body.db).toBe(true);
	});

	it("returns JSON 404 for unknown routes", async () => {
		const res = await request(app).get("/api/nope");
		expect(res.status).toBe(404);
		expect(res.body.error).toBeDefined();
	});

	it("rejects oversized JSON bodies", async () => {
		const res = await request(app)
			.post("/api/interview/64b000000000000000000001/answer")
			.set(auth("alice"))
			.send({ questionId: 0, answer: "x".repeat(200 * 1024) });
		expect(res.status).toBe(413);
	});

	it("rejects javascript: links in the profile", async () => {
		const res = await request(app).put("/api/user/me").set(auth("alice")).field("github", "javascript:alert(1)");
		expect(res.status).toBe(400);
	});

	it("normalises and saves every profile field", async () => {
		const res = await request(app)
			.put("/api/user/me")
			.set(auth("alice"))
			.field("github", "github.com/alice")
			.field("projects_links", "https://example.com/p")
			.field("skills_expertise", "Node: advanced");
		expect(res.status).toBe(200);
		expect(res.body.profile_links.github).toBe("https://github.com/alice");
		expect(res.body.profile_details.projects_links).toBe("https://example.com/p");
		expect(res.body.profile_details.skills_expertise).toBe("Node: advanced");
	});
});

describe("contact form", () => {
	const sent = [];
	afterEach(() => {
		sent.length = 0;
	});

	const valid = { name: "<b>Eve</b>", email: "eve@test.dev", subject: "Hi\r\nBcc: x@y.z", category: "<i>bug</i>", message: "<script>alert(1)</script>" };

	it("escapes every field and strips header injection", async () => {
		setTransporter({ sendMail: async (m) => sent.push(m) });
		const res = await request(makeApp()).post("/api/contact").send(valid);
		expect(res.status).toBe(200);
		const [mail] = sent;
		expect(mail.html).not.toMatch(/<script>|<b>Eve|<i>bug/);
		expect(mail.html).toContain("&lt;b&gt;Eve&lt;/b&gt;");
		expect(mail.subject).not.toMatch(/[\r\n]/);
	});

	it("validates input", async () => {
		setTransporter({ sendMail: async () => {} });
		const res = await request(makeApp()).post("/api/contact").send({ ...valid, email: "nope" });
		expect(res.status).toBe(400);
	});

	it("rejects bots that fill the honeypot", async () => {
		setTransporter({ sendMail: async () => {} });
		const res = await request(makeApp()).post("/api/contact").send({ ...valid, website: "spam.example" });
		expect(res.status).toBe(400);
	});

	it("rate limits submissions per IP", async () => {
		setTransporter({ sendMail: async () => {} });
		const app = makeApp();
		const statuses = [];
		for (let i = 0; i < 4; i++) statuses.push((await request(app).post("/api/contact").send(valid)).status);
		expect(statuses).toEqual([200, 200, 200, 429]);
	});
});
