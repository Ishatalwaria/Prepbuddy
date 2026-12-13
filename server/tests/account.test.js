import { describe, expect, it } from "vitest";
import request from "supertest";
import { auth, makeApp, setupInterview } from "./helpers.js";
import { deletedFirebaseUsers } from "./setup.js";
import Interview from "../models/InterviewModel.js";
import KnowledgeChunk from "../models/KnowledgeChunk.js";
import Report from "../models/ReportModel.js";
import Job from "../models/JobModel.js";
import User from "../models/UserModel.js";
import { UnscopedQueryError } from "../models/plugins/ownerScoped.js";
import { indexResume } from "../services/rag/index.js";

const answer = (app, uid, id, questionId) =>
	request(app).post(`/api/interview/${id}/answer`).set(auth(uid)).send({ questionId, answer: "A thoughtful answer with impact." });

describe("email verification", () => {
	const app = makeApp();

	it("blocks AI features for unverified email/password accounts", async () => {
		const res = await request(app)
			.post("/api/interview/setup")
			.set("Authorization", "Bearer unverified-dave")
			.field("interviewName", "x");
		expect(res.status).toBe(403);
		expect(res.body.error).toMatch(/verify your email/i);
	});

	it("still lets unverified users sign in and load their profile", async () => {
		const res = await request(app).get("/api/user/me").set("Authorization", "Bearer unverified-dave");
		expect(res.status).toBe(200);
	});
});

describe("onboarding", () => {
	const app = makeApp();

	it("starts incomplete and saves the user's goal", async () => {
		const me = await request(app).get("/api/user/me").set(auth("olivia"));
		expect(me.body.onboarding_completed).toBe(false);

		const bad = await request(app).put("/api/user/me/onboarding").set(auth("olivia")).send({ target_role: "", experience_level: "guru" });
		expect(bad.status).toBe(400);

		const ok = await request(app)
			.put("/api/user/me/onboarding")
			.set(auth("olivia"))
			.send({ target_role: "Backend Developer", experience_level: "junior" });
		expect(ok.status).toBe(200);
		expect(ok.body).toMatchObject({ onboarding_completed: true, target_role: "Backend Developer", experience_level: "junior" });
	});
});

describe("data export and account deletion", () => {
	const app = makeApp();

	it("exports only the user's own data", async () => {
		const id = (await setupInterview(app, "erin")).body.interview._id;
		await answer(app, "erin", id, 0);
		await setupInterview(app, "frank");

		const res = await request(app).get("/api/user/me/export").set(auth("erin"));
		expect(res.status).toBe(200);
		expect(res.headers["content-disposition"]).toMatch(/attachment/);
		expect(res.body.interviews).toHaveLength(1);
		expect(res.body.reports).toHaveLength(1);
		expect(res.body.profile.firebase_user_id).toBe("erin");
		expect(JSON.stringify(res.body)).not.toContain("frank");
	});

	it("requires explicit confirmation", async () => {
		await request(app).get("/api/user/me").set(auth("gina"));
		const res = await request(app).delete("/api/user/me").set(auth("gina")).send({});
		expect(res.status).toBe(400);
		expect(await User.countDocuments({ firebase_user_id: "gina" })).toBe(1);
	});

	it("deletes every trace of the user and nobody else's data", async () => {
		const id = (await setupInterview(app, "hank")).body.interview._id;
		await answer(app, "hank", id, 0);
		const hank = await User.findOne({ firebase_user_id: "hank" });
		await indexResume(hank._id, "Hank built a payments service in Go. B.Tech 2023.");
		await setupInterview(app, "ivy");

		const res = await request(app).delete("/api/user/me").set(auth("hank")).send({ confirm: "DELETE" });
		expect(res.status).toBe(200);

		expect(await User.countDocuments({ firebase_user_id: "hank" })).toBe(0);
		expect(await Interview.countDocuments({ user_id: hank._id })).toBe(0);
		expect(await Report.countDocuments({ userId: hank._id })).toBe(0);
		expect(await KnowledgeChunk.countDocuments({ owner_key: String(hank._id) })).toBe(0);
		// The queued grading job (which holds a copy of the answer) is gone too.
		expect(await Job.countDocuments({ "payload.userId": String(hank._id) })).toBe(0);
		expect(deletedFirebaseUsers).toContain("hank");

		const ivy = await User.findOne({ firebase_user_id: "ivy" });
		expect(await Interview.countDocuments({ user_id: ivy._id })).toBe(1);
	});
});

describe("row-level security guard", () => {
	it("refuses queries that are not scoped to an owner", async () => {
		await expect(Interview.find({})).rejects.toBeInstanceOf(UnscopedQueryError);
		await expect(Report.findOne({ interviewId: "64b000000000000000000001" })).rejects.toBeInstanceOf(UnscopedQueryError);
		await expect(Report.deleteMany({})).rejects.toBeInstanceOf(UnscopedQueryError);
		await expect(KnowledgeChunk.find({ source_type: "resume" })).rejects.toBeInstanceOf(UnscopedQueryError);
		await expect(Interview.aggregate([{ $match: {} }])).rejects.toBeInstanceOf(UnscopedQueryError);
	});

	it("allows scoped queries and explicit opt-outs", async () => {
		await expect(Interview.find({ user_id: "64b000000000000000000001" })).resolves.toEqual([]);
		await expect(Interview.find({}).setOptions({ unscoped: true })).resolves.toEqual([]);
	});
});
