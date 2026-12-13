import { describe, expect, it, vi } from "vitest";
import request from "supertest";
import { auth, makeApp, setupInterview } from "./helpers.js";
import Report from "../models/ReportModel.js";
import { drainQueue } from "../services/queue/index.js";
import Job from "../models/JobModel.js";
import * as ai from "../services/aiService.js";

const answer = (app, uid, id, questionId, text = "I would design it with caching because it improves latency and the result is measurable impact.") =>
	request(app).post(`/api/interview/${id}/answer`).set(auth(uid)).send({ questionId, answer: text });

describe("interview setup", () => {
	const app = makeApp();

	it("creates an interview with the requested number of questions", async () => {
		const res = await setupInterview(app, "alice", { numOfQuestions: 4 });
		expect(res.status).toBe(202);
		expect(res.body.interview.status).toBe("in_progress");
		expect(res.body.interview.questions).toHaveLength(4);
		expect(res.body.interview.interview_type).toBe("technical");
	});

	it("returns at once and generates the questions in a background job", async () => {
		const res = await setupInterview(app, "alice", { raw: true });
		expect(res.status).toBe(202);
		expect(res.body.interview.status).toBe("preparing");
		expect(res.body.interview.questions).toEqual([]);
		const id = res.body.interview._id;

		// Answering before the questions exist is refused, not accepted against nothing.
		const early = await request(app).post(`/api/interview/${id}/answer`).set(auth("alice")).send({ questionId: 0, answer: "hello there" });
		expect(early.status).toBe(409);

		await drainQueue();
		const ready = await request(app).get(`/api/interview/${id}`).set(auth("alice"));
		expect(ready.body.status).toBe("in_progress");
		expect(ready.body.questions).toHaveLength(3);
		expect(ready.body.questions_source).toBe("fallback"); // no API key in tests
		expect(JSON.stringify(ready.body)).not.toContain("resume_text");
	});

	it("retries question generation on AI errors and only falls back on the last attempt", async () => {
		const spy = vi.spyOn(ai, "generateQuestions").mockRejectedValue(new Error("503 overloaded"));
		const res = await setupInterview(app, "alice", { raw: true });
		const id = res.body.interview._id;
		for (let i = 0; i < 4; i++) {
			await Job.updateMany({ status: "queued" }, { $set: { runAt: new Date(0) } });
			await drainQueue();
		}
		const flags = spy.mock.calls.map((c) => c[1].allowFallback);
		spy.mockRestore();
		// Attempts 1-3 must not fall back; attempt 4 may (here the mock still throws, so the
		// onFailed hook makes one more, fallback-allowed call).
		expect(flags.slice(0, 4)).toEqual([false, false, false, true]);
		// Even when every attempt fails, the user gets offline questions instead of being stuck.
		const ready = await request(app).get(`/api/interview/${id}`).set(auth("alice"));
		expect(ready.body.status).toBe("in_progress");
		expect(ready.body.questions_source).toBe("fallback");
		expect(ready.body.questions).toHaveLength(3);
	});

	it("never sends preferred answers to the client", async () => {
		const res = await setupInterview(app, "alice");
		const id = res.body.interview._id;
		expect(JSON.stringify(res.body)).not.toContain("preferred_answer");
		const get = await request(app).get(`/api/interview/${id}`).set(auth("alice"));
		expect(get.status).toBe(200);
		expect(JSON.stringify(get.body)).not.toContain("preferred_answer");
	});

	it.each([
		[{ interviewName: "" }, "interviewName"],
		[{ numOfQuestions: 50 }, "numOfQuestions"],
		[{ interviewType: "trivia" }, "interviewType"],
		[{ experienceLevel: "wizard" }, "experienceLevel"],
	])("rejects invalid input %o", async (overrides, field) => {
		const res = await setupInterview(app, "alice", overrides);
		expect(res.status).toBe(400);
		expect(res.body.details.map((d) => d.field)).toContain(field);
	});

	it("rejects a file that claims to be a PDF but is not", async () => {
		const res = await setupInterview(app, "alice").attach("resume", Buffer.from("not a pdf at all"), {
			filename: "resume.pdf",
			contentType: "application/pdf",
		});
		expect(res.status).toBe(400);
		expect(res.body.error).toMatch(/valid PDF/);
	});

	it("rejects non-PDF uploads", async () => {
		const res = await setupInterview(app, "alice").attach("resume", Buffer.from("hello"), {
			filename: "resume.txt",
			contentType: "text/plain",
		});
		expect(res.status).toBe(400);
	});
});

describe("authorization (ownership)", () => {
	const app = makeApp();

	it("hides other users' interviews, answers and reports", async () => {
		const created = await setupInterview(app, "alice");
		const id = created.body.interview._id;
		await answer(app, "alice", id, 0);

		const get = await request(app).get(`/api/interview/${id}`).set(auth("mallory"));
		expect(get.status).toBe(404);

		const post = await answer(app, "mallory", id, 1);
		expect(post.status).toBe(404);

		const report = await request(app).get(`/api/report/${id}`).set(auth("mallory"));
		expect(report.status).toBe(404);

		const list = await request(app).get("/api/interview").set(auth("mallory"));
		expect(list.body).toEqual([]);
	});

	it("rejects malformed ids with 400", async () => {
		const res = await request(app).get("/api/interview/not-an-id").set(auth("alice"));
		expect(res.status).toBe(400);
	});
});

describe("answer flow", () => {
	const app = makeApp();

	it("completes the interview and builds the report exactly once", async () => {
		const id = (await setupInterview(app, "alice")).body.interview._id;

		const r0 = await answer(app, "alice", id, 0);
		expect(r0.status).toBe(202);
		expect(r0.body).toMatchObject({ answeredCount: 1, totalQuestions: 3, completed: false, evaluation: "queued" });

		// Saved immediately, graded later.
		const partial = await request(app).get(`/api/report/${id}`).set(auth("alice"));
		expect(partial.body.answers[0].evaluation).toBe("pending");
		// In-progress report must not reveal the answer key.
		expect(partial.body.answers[0]).not.toHaveProperty("preferredAnswer");

		await answer(app, "alice", id, 1);
		const last = await answer(app, "alice", id, 2, "I don't know");
		expect(last.body.completed).toBe(true);

		// Not finalized until the background grading has run.
		const grading = await request(app).get(`/api/report/${id}`).set(auth("alice"));
		expect(grading.body.completedAt).toBeNull();
		await drainQueue();

		const report = await request(app).get(`/api/report/${id}`).set(auth("alice"));
		expect(report.status).toBe(200);
		expect(report.body.answers).toHaveLength(3);
		expect(report.body.answers.every((a) => a.evaluation === "done")).toBe(true);
		expect(report.body.answers[2].score).toBe(0);
		expect(report.body.finalScore).toBeTypeOf("number");
		expect(report.body.strengths.length).toBeGreaterThan(0);
		expect(report.body.areaOfImprovement.length).toBeGreaterThan(0);
		expect(report.body.answers[0]).toHaveProperty("preferredAnswer");

		const interview = await request(app).get(`/api/interview/${id}`).set(auth("alice"));
		expect(interview.body.status).toBe("completed");
		expect(interview.body.answered_question_indexes).toEqual([0, 1, 2]);

		const more = await answer(app, "alice", id, 0);
		expect(more.status).toBe(409);
	});

	it("rejects answering the same question twice", async () => {
		const id = (await setupInterview(app, "alice")).body.interview._id;
		expect((await answer(app, "alice", id, 1)).status).toBe(202);
		expect((await answer(app, "alice", id, 1)).status).toBe(409);
	});

	it("handles concurrent double submits without duplicating answers", async () => {
		const id = (await setupInterview(app, "alice")).body.interview._id;
		const results = await Promise.all([answer(app, "alice", id, 0), answer(app, "alice", id, 0), answer(app, "alice", id, 0)]);
		expect(results.filter((r) => r.status === 202)).toHaveLength(1);
		const report = await Report.findOne({ interviewId: id }).setOptions({ unscoped: true });
		expect(report.answers).toHaveLength(1);
		expect(await Report.countDocuments({ interviewId: id }).setOptions({ unscoped: true })).toBe(1);
	});

	it("rejects an out-of-range question index", async () => {
		const id = (await setupInterview(app, "alice")).body.interview._id;
		const res = await answer(app, "alice", id, 7);
		expect(res.status).toBe(400);
	});

	it("lists only completed reports for the dashboard", async () => {
		const id = (await setupInterview(app, "alice")).body.interview._id;
		await answer(app, "alice", id, 0);
		let list = await request(app).get("/api/report").set(auth("alice"));
		expect(list.body).toHaveLength(0);
		await answer(app, "alice", id, 1);
		await answer(app, "alice", id, 2);
		await drainQueue();
		list = await request(app).get("/api/report").set(auth("alice"));
		expect(list.body).toHaveLength(1);
		expect(list.body[0].interviewId.interview_name).toBe("Mock 1");
	});
});
