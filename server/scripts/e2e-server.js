/**
 * Starts the API for the signed-in browser tests (client/e2e/interview.flow.spec.js):
 * a throwaway in-memory MongoDB, stub auth, and no external services. With no
 * GEMINI_API_KEY the AI service uses its offline generator and grader, so runs are
 * free and deterministic. It never loads server/.env.
 *
 *   node scripts/e2e-server.js        # listens on PORT (default 5999)
 */
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Reuse the MongoDB binary the unit tests cached in server/node_modules, whatever folder
// this is started from (otherwise a ~600 MB download).
const localCache = fileURLToPath(new URL("../node_modules/.cache/mongodb-memory-server", import.meta.url));
if (existsSync(localCache)) process.env.MONGOMS_DOWNLOAD_DIR ||= localCache;
const { MongoMemoryServer } = await import("mongodb-memory-server");

const mongo = await MongoMemoryServer.create();

Object.assign(process.env, {
	SKIP_DOTENV: "true",
	NODE_ENV: "test",
	E2E_AUTH_STUB: "true",
	MONGO_URL: mongo.getUri(),
	PORT: process.env.PORT || "5999",
	CLIENT_ORIGINS: process.env.CLIENT_ORIGINS || "http://127.0.0.1:4174",
	RATE_LIMIT_GLOBAL_PER_MIN: "10000",
	RATE_LIMIT_INTERVIEW_SETUP_PER_HOUR: "1000",
	RATE_LIMIT_ANSWERS_PER_MIN: "1000",
});
for (const key of ["GEMINI_API_KEY", "CLOUDINARY_API_SECRET", "SMTP_PASS", "SENTRY_DSN", "FIREBASE_SERVICE_ACCOUNT_BASE64"]) {
	delete process.env[key];
}

const stop = async () => {
	await mongo.stop().catch(() => {});
	process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

await import("../index.js");
