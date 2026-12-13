import env, { assertProductionConfig, features } from "./config/env.js";
import { initSentry } from "./config/sentry.js";
import { connectDB, disconnectDB } from "./config/db.js";
import { initFirebase } from "./config/firebase.js";
import { createApp } from "./app.js";
import { ensureKnowledgeBase } from "./services/rag/index.js";
import { startWorker } from "./services/queue/index.js";
import { requeuePendingEvaluations } from "./services/interviewService.js";

assertProductionConfig();
const sentry = initSentry();

const start = async () => {
	if (!initFirebase()) {
		console.warn("Firebase Admin is not configured: authenticated routes will return 503.");
	}
	await connectDB();
	console.log("MongoDB connected");
	console.log(
		`Features: ai=${features.ai} uploads=${features.cloudinary} email=${features.email} rag=${env.RAG_ENABLED} vectorIndex=${env.VECTOR_SEARCH_INDEX || "in-process"} sentry=${sentry}`
	);
	// Build the RAG knowledge base on first boot (in the background; startup doesn't wait).
	ensureKnowledgeBase().catch((err) => console.error("[rag] knowledge base indexing failed:", err?.message || err));

	let stopWorker = async () => {};
	if (env.WORKER_IN_API) {
		stopWorker = startWorker({ concurrency: env.WORKER_CONCURRENCY });
		requeuePendingEvaluations().catch((err) => console.error("[queue] requeue sweep failed:", err?.message || err));
	}

	const server = createApp().listen(env.PORT, () => {
		console.log(`Server listening on port ${env.PORT} (${env.NODE_ENV})`);
	});
	// AI calls can take a while; keep sockets open longer than the AI timeout.
	server.requestTimeout = env.AI_TIMEOUT_MS * 4;

	const shutdown = (signal) => {
		console.log(`${signal} received, shutting down...`);
		server.close(async () => {
			await stopWorker().catch(() => {}); // let in-flight jobs finish
			await disconnectDB().catch(() => {});
			process.exit(0);
		});
		setTimeout(() => process.exit(1), 10000).unref();
	};
	process.on("SIGTERM", () => shutdown("SIGTERM"));
	process.on("SIGINT", () => shutdown("SIGINT"));
};

process.on("unhandledRejection", (err) => {
	console.error("Unhandled promise rejection:", err);
});

start().catch((err) => {
	console.error("Failed to start server:", err?.message || err);
	process.exit(1);
});
