import mongoose from "mongoose";

/**
 * A durable background job (see services/queue). Stored in MongoDB so the queue
 * needs no extra infrastructure and survives restarts.
 *
 * Lifecycle: queued -> running -> done
 *                        |-> queued again (retry with backoff)
 *                        |-> failed (after maxAttempts)
 * A "running" job whose lock expired (its worker crashed) is picked up again.
 */
export const JOB_STATUSES = ["queued", "running", "done", "failed"];

const jobSchema = new mongoose.Schema(
	{
		type: { type: String, required: true },
		// Enqueuing the same logical job twice is a no-op (idempotent producers).
		dedupeKey: { type: String, required: true, unique: true },
		payload: { type: mongoose.Schema.Types.Mixed, default: {} },
		status: { type: String, enum: JOB_STATUSES, default: "queued" },
		attempts: { type: Number, default: 0 },
		maxAttempts: { type: Number, default: 4 },
		runAt: { type: Date, default: Date.now },
		lockedUntil: { type: Date, default: null },
		lockedBy: { type: String, default: null },
		lastError: { type: String, default: null },
		finishedAt: { type: Date, default: null },
	},
	{ timestamps: true, collection: "jobs" }
);

// The worker's claim query: next runnable job by time.
jobSchema.index({ status: 1, runAt: 1 });
jobSchema.index({ status: 1, lockedUntil: 1 });
jobSchema.index({ "payload.userId": 1 });
// Finished jobs are deleted automatically after 7 days.
jobSchema.index({ finishedAt: 1 }, { expireAfterSeconds: 7 * 24 * 3600 });

const Job = mongoose.model("Job", jobSchema);
export default Job;
