import dotenv from "dotenv";
import { z } from "zod";

// The end-to-end test server sets SKIP_DOTENV so a developer's real .env (production
// database, API keys) is never loaded into a test run.
if (process.env.SKIP_DOTENV !== "true") dotenv.config();

/**
 * Every environment variable the server reads is declared and validated here,
 * once, at startup. Nothing else in the codebase reads process.env directly.
 */

const optionalString = z
	.string()
	.trim()
	.transform((v) => (v === "" ? undefined : v))
	.optional();

const csv = (fallback) =>
	z
		.string()
		.optional()
		.transform((v) =>
			(v ?? fallback)
				.split(",")
				.map((s) => s.trim())
				.filter(Boolean)
		);

const schema = z.object({
	NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
	PORT: z.coerce.number().int().positive().default(5000),

	// Comma-separated list of exact origins allowed to call the API.
	CLIENT_ORIGINS: csv("http://localhost:5173"),
	// Number of reverse proxies in front of the app (Render/Railway/Heroku = 1).
	TRUST_PROXY: z.coerce.number().int().min(0).default(1),

	MONGO_URL: optionalString,
	MONGO_MAX_POOL_SIZE: z.coerce.number().int().positive().default(20),

	// Firebase Admin service account: base64 of the JSON file (recommended) or the raw JSON.
	FIREBASE_SERVICE_ACCOUNT_BASE64: optionalString,
	FIREBASE_SERVICE_ACCOUNT: optionalString,
	// When true, every request also checks the token was not revoked (one extra Firebase call).
	FIREBASE_CHECK_REVOKED: z
		.enum(["true", "false"])
		.default("false")
		.transform((v) => v === "true"),

	// End-to-end tests only: accept unsigned stub tokens instead of real Firebase tokens.
	// Refused in production by assertProductionConfig().
	E2E_AUTH_STUB: z
		.enum(["true", "false"])
		.default("false")
		.transform((v) => v === "true"),

	GEMINI_API_KEY: optionalString,
	GEMINI_MODELS: csv("gemini-2.5-flash-lite,gemini-2.5-flash"),
	AI_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),

	// Require a verified email (for email/password accounts) before AI-cost features.
	REQUIRE_EMAIL_VERIFICATION: z
		.enum(["true", "false"])
		.default("true")
		.transform((v) => v === "true"),

	// RAG: retrieval-augmented generation over the knowledge base and the user's resume.
	RAG_ENABLED: z
		.enum(["true", "false"])
		.default("true")
		.transform((v) => v === "true"),
	EMBEDDING_MODEL: z.string().default("gemini-embedding-001"),
	EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(768),
	// Name of the Atlas Vector Search index on knowledge_chunks. Empty = in-process cosine search.
	VECTOR_SEARCH_INDEX: optionalString,

	// Background job queue (answer grading). The API process runs a worker too unless
	// WORKER_IN_API=false, in which case run `npm run worker` as a separate service.
	WORKER_IN_API: z
		.enum(["true", "false"])
		.default("true")
		.transform((v) => v === "true"),
	WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(20).default(2),

	// Error tracking (optional). Create a Node.js project at sentry.io.
	SENTRY_DSN: optionalString,
	SENTRY_ENVIRONMENT: optionalString,

	CLOUDINARY_CLOUD_NAME: optionalString,
	CLOUDINARY_API_KEY: optionalString,
	CLOUDINARY_API_SECRET: optionalString,

	SMTP_HOST: optionalString,
	SMTP_PORT: z.coerce.number().int().positive().default(587),
	SMTP_SECURE: z
		.enum(["true", "false"])
		.optional()
		.transform((v) => (v === undefined ? undefined : v === "true")),
	SMTP_USER: optionalString,
	SMTP_PASS: optionalString,
	EMAIL_SERVICE: optionalString,
	EMAIL_RECEIVER: optionalString,

	// Rate limits (per window). Tune without redeploying code.
	RATE_LIMIT_GLOBAL_PER_MIN: z.coerce.number().int().positive().default(120),
	RATE_LIMIT_INTERVIEW_SETUP_PER_HOUR: z.coerce.number().int().positive().default(10),
	RATE_LIMIT_ANSWERS_PER_MIN: z.coerce.number().int().positive().default(20),
	RATE_LIMIT_CONTACT_PER_HOUR: z.coerce.number().int().positive().default(5),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
	console.error("Invalid environment configuration:");
	for (const issue of parsed.error.issues) {
		console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
	}
	process.exit(1);
}

const env = parsed.data;

export const isProduction = env.NODE_ENV === "production";
export const isTest = env.NODE_ENV === "test";

/** Variables the app cannot run without in production. */
export const assertProductionConfig = () => {
	if (!isProduction) return;
	if (env.E2E_AUTH_STUB) {
		console.error("E2E_AUTH_STUB must never be enabled in production.");
		process.exit(1);
	}
	const missing = [];
	if (!env.MONGO_URL) missing.push("MONGO_URL");
	if (!env.FIREBASE_SERVICE_ACCOUNT_BASE64 && !env.FIREBASE_SERVICE_ACCOUNT) {
		missing.push("FIREBASE_SERVICE_ACCOUNT_BASE64");
	}
	if (env.CLIENT_ORIGINS.some((o) => o.includes("localhost"))) {
		console.warn("CLIENT_ORIGINS contains localhost in production. Is that intended?");
	}
	if (missing.length) {
		console.error(`Missing required production environment variables: ${missing.join(", ")}`);
		process.exit(1);
	}
};

export const features = {
	ai: Boolean(env.GEMINI_API_KEY),
	cloudinary: Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET),
	email: Boolean(env.SMTP_USER && env.SMTP_PASS),
};

export default env;
