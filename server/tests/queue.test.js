import { describe, expect, it, vi } from "vitest";
import request from "supertest";
import Job from "../models/JobModel.js";
import Report from "../models/ReportModel.js";
import { claimNext, drainQueue, enqueue, registerHandler, runJob, startWorker } from "../services/queue/index.js";
import { auth, makeApp, setupInterview } from "./helpers.js";
import * as ai from "../services/aiService.js";

const waitFor = async (check, timeoutMs = 5000) => {
	const start = Date.now();
	while (Date.now() - start < timeoutMs) {
		if (await check()) return;
		await new Promise((r) => setTimeout(r, 25));
	}
	throw new Error("condition not met in time");
};

describe("job queue", () => {
	it("deduplicates jobs with the same key", async () => {
		await Promise.all([1, 2, 3].map(() => enqueue("noop", {}, { dedupeKey: "same" })));
		expect(await Job.countDocuments({ dedupeKey: "same" })).toBe(1);
	});

	it("never gives the same job to two workers", async () => {
		await Promise.all(Array.from({ length: 20 }, (_, i) => enqueue("noop", { i })));
		const claims = await Promise.all(Array.from({ length: 30 }, (_, i) => claimNext(`w${i}`)));
		const ids = claims.filter(Boolean).map((j) => String(j._id));
		expect(ids).toHaveLength(20);
		expect(new Set(ids).size).toBe(20);
	});

	it("processes each job exactly once under concurrent workers", async () => {
		const seen = [];
		registerHandler("count", async ({ i }) => {
			seen.push(i);
		});
		await Promise.all(Array.from({ length: 25 }, (_, i) => enqueue("count", { i })));
		await Promise.all([drainQueue(), drainQueue(), drainQueue()]);
		expect(seen.sort((a, b) => a - b)).toEqual(Array.from({ length: 25 }, (_, i) => i));
		expect(await Job.countDocuments({ status: "done" })).toBe(25);
	});

	it("retries with exponential backoff, then succeeds", async () => {
		let calls = 0;
		registerHandler("flaky", async () => {
			calls += 1;
			if (calls < 3) throw new Error("temporary");
		});
		await enqueue("flaky", {}, { dedupeKey: "flaky-1" });

		await runJob(await claimNext("w"));
		let job = await Job.findOne({ dedupeKey: "flaky-1" }).lean();
		expect(job).toMatchObject({ status: "queued", attempts: 1, lastError: "temporary" });
		expect(job.runAt.getTime()).toBeGreaterThan(Date.now()); // backed off
		expect(await claimNext("w")).toBeNull(); // not runnable yet

		// Fast-forward the backoff twice.
		for (let i = 0; i < 2; i++) {
			await Job.updateOne({ dedupeKey: "flaky-1" }, { $set: { runAt: new Date(0) } });
			await runJob(await claimNext("w"));
		}
		job = await Job.findOne({ dedupeKey: "flaky-1" }).lean();
		expect(job).toMatchObject({ status: "done", attempts: 3 });
	});

	it("marks a job failed after maxAttempts and calls onFailed", async () => {
		const onFailed = vi.fn();
		registerHandler("broken", async () => Promise.reject(new Error("always")), { onFailed });
		await enqueue("broken", { x: 1 }, { dedupeKey: "broken-1", maxAttempts: 2 });
		for (let i = 0; i < 2; i++) {
			await Job.updateOne({ dedupeKey: "broken-1" }, { $set: { runAt: new Date(0) } });
			await runJob(await claimNext("w"));
		}
		expect(await Job.findOne({ dedupeKey: "broken-1" }).lean()).toMatchObject({ status: "failed", attempts: 2 });
		expect(onFailed).toHaveBeenCalledWith({ x: 1 }, expect.any(Error));
	});

	it("recovers a job whose worker crashed (expired lock)", async () => {
		registerHandler("recover", async () => {});
		await enqueue("recover", {}, { dedupeKey: "recover-1" });
		await claimNext("crashed-worker"); // claimed, then the worker "dies"
		expect(await claimNext("other")).toBeNull(); // still locked

		await Job.updateOne({ dedupeKey: "recover-1" }, { $set: { lockedUntil: new Date(Date.now() - 1000) } });
		const job = await claimNext("other");
		expect(job).toMatchObject({ lockedBy: "other", attempts: 2 });
		await runJob(job);
		expect(await Job.findOne({ dedupeKey: "recover-1" }).lean()).toMatchObject({ status: "done" });
	});

	it("a wake-up sent while the worker is busy claiming is not lost", async () => {
		// Regression test for a lost-wakeup race: enqueue right after start, while the
		// loops are still inside their first (empty) claim, before they go to sleep.
		for (let round = 0; round < 5; round++) {
			let ran = false;
			registerHandler(`race-${round}`, async () => {
				ran = true;
			});
			const stop = startWorker({ concurrency: 1, pollMs: 60_000 });
			try {
				await enqueue(`race-${round}`, {});
				await waitFor(() => ran, 3000);
			} finally {
				await stop();
			}
		}
	});

	it("a background worker picks up new jobs immediately", async () => {
		let ran = false;
		registerHandler("wake", async () => {
			ran = true;
		});
		const stop = startWorker({ concurrency: 2, pollMs: 60_000 });
		try {
			await enqueue("wake", {});
			await waitFor(() => ran);
		} finally {
			await stop();
		}
	});
});

describe("background answer grading", () => {
	const app = makeApp();
	const answer = (uid, id, questionId) =>
		request(app).post(`/api/interview/${id}/answer`).set(auth(uid)).send({ questionId, answer: "I would add caching and indexes to cut latency." });

	it("answers return before grading; the report completes when grading finishes", async () => {
		const id = (await setupInterview(app, "q1", { numOfQuestions: 2 })).body.interview._id;
		expect((await answer("q1", id, 0)).status).toBe(202);
		expect((await answer("q1", id, 1)).status).toBe(202);
		expect(await Job.countDocuments({ type: "evaluate_answer" })).toBe(2);

		await drainQueue();
		const report = (await request(app).get(`/api/report/${id}`).set(auth("q1"))).body;
		expect(report.completedAt).not.toBeNull();
		expect(report.answers.map((a) => a.evaluation)).toEqual(["done", "done"]);
		expect(await Job.countDocuments({ type: "finalize_report" })).toBe(1);
		// No API key in tests, so the offline grader is used and the report says so.
		expect(report.answers.map((a) => a.gradedBy)).toEqual(["heuristic", "heuristic"]);
		expect(report.summaryBy).toBe("heuristic");
	});

	it("retries an AI grading error instead of silently using the keyword grader", async () => {
		const id = (await setupInterview(app, "q4", { numOfQuestions: 1 })).body.interview._id;
		const real = ai.analyzeAnswer;
		const spy = vi.spyOn(ai, "analyzeAnswer");
		spy.mockRejectedValueOnce(new Error("503 overloaded")).mockImplementation((args) => real(args));
		await answer("q4", id, 0);

		await drainQueue(); // attempt 1 fails and is re-queued with backoff
		let report = await Report.findOne({ interviewId: id }).setOptions({ unscoped: true }).lean();
		expect(report.answers[0].evaluation).toBe("pending");
		expect(spy.mock.calls[0][0].allowFallback).toBe(false);

		await Job.updateMany({ status: "queued" }, { $set: { runAt: new Date(0) } });
		await drainQueue(); // attempt 2 succeeds
		spy.mockRestore();
		report = await Report.findOne({ interviewId: id }).setOptions({ unscoped: true }).lean();
		expect(report.answers[0].evaluation).toBe("done");
		expect(report.completedAt).not.toBeNull();
	});

	it("only the last attempt may fall back to the heuristic grader", async () => {
		const id = (await setupInterview(app, "q5", { numOfQuestions: 1 })).body.interview._id;
		const spy = vi.spyOn(ai, "analyzeAnswer").mockRejectedValue(new Error("503 overloaded"));
		await answer("q5", id, 0);
		for (let i = 0; i < 4; i++) {
			await Job.updateMany({ status: "queued" }, { $set: { runAt: new Date(0) } });
			await drainQueue();
		}
		const flags = spy.mock.calls.map((c) => c[0].allowFallback);
		spy.mockRestore();
		expect(flags).toEqual([false, false, false, true]);
	});

	it("a permanently failing grader still produces a report, excluding the ungraded answer", async () => {
		const id = (await setupInterview(app, "q2", { numOfQuestions: 2 })).body.interview._id;
		const spy = vi.spyOn(ai, "analyzeAnswer");
		await answer("q2", id, 0);
		await drainQueue(); // answer 0 graded normally

		spy.mockRejectedValue(new Error("LLM down"));
		await answer("q2", id, 1);
		for (let i = 0; i < 4; i++) {
			await Job.updateMany({ status: "queued" }, { $set: { runAt: new Date(0) } });
			await drainQueue();
		}
		spy.mockRestore();

		const report = await Report.findOne({ interviewId: id }).setOptions({ unscoped: true }).lean();
		expect(report.answers.find((a) => a.questionIndex === 1).evaluation).toBe("failed");
		expect(report.completedAt).not.toBeNull();
		expect(report.finalScore).toBe(report.answers.find((a) => a.questionIndex === 0).score);
	});

	it("re-running a grading job does not change a finished result", async () => {
		const id = (await setupInterview(app, "q3", { numOfQuestions: 1 })).body.interview._id;
		await answer("q3", id, 0);
		await drainQueue();
		const before = await Report.findOne({ interviewId: id }).setOptions({ unscoped: true }).lean();

		// Simulate at-least-once delivery: the same job runs again.
		await Job.updateMany({}, { $set: { status: "queued", runAt: new Date(0) } });
		await drainQueue();
		const after = await Report.findOne({ interviewId: id }).setOptions({ unscoped: true }).lean();
		expect(after.answers[0].score).toBe(before.answers[0].score);
		expect(after.completedAt.getTime()).toBe(before.completedAt.getTime());
	});
});
