/**
 * Standalone background worker. Run it as a separate service (and set
 * WORKER_IN_API=false on the API) to scale API instances and workers independently.
 *   npm run worker
 */
import env, { assertProductionConfig } from "./config/env.js";
import { initSentry } from "./config/sentry.js";
import { connectDB, disconnectDB } from "./config/db.js";
import { startWorker } from "./services/queue/index.js";
import { requeuePendingEvaluations } from "./services/interviewService.js"; // also registers the job handlers

assertProductionConfig();
initSentry();

await connectDB();
const requeued = await requeuePendingEvaluations();
if (requeued) console.log(`[queue] re-queued ${requeued} pending evaluations`);
const stop = startWorker({ concurrency: env.WORKER_CONCURRENCY });

const shutdown = async (signal) => {
	console.log(`${signal} received, finishing in-flight jobs...`);
	setTimeout(() => process.exit(1), 30000).unref();
	await stop();
	await disconnectDB().catch(() => {});
	process.exit(0);
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
