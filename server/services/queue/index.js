import { EventEmitter } from "node:events";
import { randomUUID } from "node:crypto";
import Job from "../../models/JobModel.js";

/**
 * A small durable job queue on top of MongoDB.
 *
 * Why not run slow AI work inside the HTTP request? A request that waits 5-30s for
 * an LLM ties up a connection, times out behind proxies, and loses the work if the
 * process restarts. Instead the API stores the job and returns immediately; workers
 * process it in the background.
 *
 * Guarantees:
 * - At-least-once delivery. A job is claimed atomically (findOneAndUpdate), so two
 *   workers never run it at the same time, and a crashed worker's job is retried once
 *   its lock expires. Handlers must therefore be idempotent.
 * - Retries with exponential backoff, then "failed" plus an onFailed hook.
 * - Idempotent enqueue via a unique dedupeKey.
 *
 * Swapping this for BullMQ/Redis or SQS later only changes this file.
 */

const LOCK_MS = 2 * 60 * 1000; // longer than the slowest AI call (AI_TIMEOUT_MS x models)
const BASE_BACKOFF_MS = 2000;

const handlers = new Map();
const wake = new EventEmitter();
wake.setMaxListeners(100);

/**
 * @param {string} type
 * @param {(payload: object, ctx: {attempt: number, job: object}) => Promise<void>} handle
 * @param {{ onFailed?: (payload: object, error: Error) => Promise<void> }} [options]
 */
export const registerHandler = (type, handle, options = {}) => {
	handlers.set(type, { handle, onFailed: options.onFailed });
};

/** Adds a job. Re-adding a job with the same dedupeKey does nothing. */
export const enqueue = async (type, payload, { dedupeKey, delayMs = 0, maxAttempts } = {}) => {
	const key = dedupeKey || `${type}:${randomUUID()}`;
	await Job.updateOne(
		{ dedupeKey: key },
		{
			$setOnInsert: {
				type,
				dedupeKey: key,
				payload,
				status: "queued",
				runAt: new Date(Date.now() + delayMs),
				...(maxAttempts ? { maxAttempts } : {}),
			},
		},
		{ upsert: true }
	).catch((err) => {
		// Two producers racing on the same key: the other one won, which is fine.
		if (err?.code !== 11000) throw err;
	});
	wake.emit("job");
	return key;
};

/** Atomically takes the next runnable job (or a job whose worker died). */
export const claimNext = (workerId) => {
	const now = new Date();
	return Job.findOneAndUpdate(
		{
			$or: [
				{ status: "queued", runAt: { $lte: now } },
				{ status: "running", lockedUntil: { $lt: now } },
			],
		},
		{
			$set: { status: "running", lockedUntil: new Date(now.getTime() + LOCK_MS), lockedBy: workerId },
			$inc: { attempts: 1 },
		},
		{ sort: { runAt: 1 }, returnDocument: "after" }
	).lean();
};

export const backoffMs = (attempt) => BASE_BACKOFF_MS * 2 ** (attempt - 1);

/** Runs one claimed job and records the outcome. Never throws. */
export const runJob = async (job) => {
	const handler = handlers.get(job.type);
	// Only the worker that still holds the lock may record the result.
	const mine = { _id: job._id, lockedBy: job.lockedBy, status: "running" };
	try {
		if (!handler) throw new Error(`No handler registered for job type "${job.type}"`);
		await handler.handle(job.payload, { attempt: job.attempts, job });
		await Job.updateOne(mine, { $set: { status: "done", finishedAt: new Date(), lockedUntil: null, lastError: null } });
	} catch (err) {
		const message = String(err?.message || err).slice(0, 500);
		if (job.attempts >= job.maxAttempts) {
			await Job.updateOne(mine, { $set: { status: "failed", finishedAt: new Date(), lockedUntil: null, lastError: message } });
			console.error(`[queue] ${job.type} failed permanently after ${job.attempts} attempts: ${message}`);
			try {
				await handler?.onFailed?.(job.payload, err);
			} catch (hookErr) {
				console.error(`[queue] onFailed hook for ${job.type} threw:`, hookErr?.message || hookErr);
			}
		} else {
			const delay = backoffMs(job.attempts);
			await Job.updateOne(mine, {
				$set: { status: "queued", runAt: new Date(Date.now() + delay), lockedUntil: null, lastError: message },
			});
			console.warn(`[queue] ${job.type} attempt ${job.attempts} failed, retrying in ${delay}ms: ${message}`);
		}
	}
};

/**
 * Processes jobs until none are runnable right now. Used by tests and scripts;
 * production uses startWorker().
 */
export const drainQueue = async ({ workerId = `drain-${randomUUID()}`, maxJobs = 1000 } = {}) => {
	let processed = 0;
	while (processed < maxJobs) {
		const job = await claimNext(workerId);
		if (!job) break;
		await runJob(job);
		processed += 1;
	}
	return processed;
};

/**
 * Starts `concurrency` polling loops. New jobs wake the loops immediately in this
 * process; jobs enqueued by other processes are picked up within pollMs.
 * Returns stop(), which waits for in-flight jobs to finish.
 */
export const startWorker = ({ concurrency = 2, pollMs = 2000 } = {}) => {
	const workerId = `worker-${process.pid}-${randomUUID().slice(0, 8)}`;
	let running = true;
	// One resolver per sleeping loop, so a new job can wake all of them. A wake that
	// arrives while no loop is asleep (they're all mid-claim) is remembered, otherwise
	// it would be lost and the job would wait a full poll interval (lost-wakeup race).
	const sleepers = new Set();
	let wakePending = false;
	const wakeAll = () => {
		wakePending = true;
		for (const resolve of sleepers) resolve();
		sleepers.clear();
	};
	wake.on("job", wakeAll);

	const sleep = () =>
		new Promise((resolve) => {
			if (wakePending) {
				wakePending = false;
				resolve();
				return;
			}
			const done = () => {
				clearTimeout(timer);
				sleepers.delete(done);
				wakePending = false;
				resolve();
			};
			const timer = setTimeout(done, pollMs);
			sleepers.add(done);
		});

	const loop = async () => {
		while (running) {
			let job = null;
			try {
				job = await claimNext(workerId);
			} catch (err) {
				console.error("[queue] claim failed:", err?.message || err);
			}
			if (job) await runJob(job);
			else if (running) await sleep();
		}
	};

	const loops = Array.from({ length: concurrency }, loop);
	console.log(`[queue] worker ${workerId} started (concurrency ${concurrency})`);

	return async () => {
		running = false;
		wake.off("job", wakeAll);
		wakeAll();
		await Promise.all(loops);
	};
};

/** Queue health for /api/health and debugging. */
export const queueStats = async () => {
	const rows = await Job.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]);
	return Object.fromEntries(rows.map((r) => [r._id, r.count]));
};
