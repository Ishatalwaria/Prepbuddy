import rateLimit from "express-rate-limit";
import env from "../config/env.js";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

const json429 = (message) => (_req, res) => res.status(429).json({ error: message });

/** Rate-limit by signed-in user when known, otherwise by client IP. */
const userOrIp = (req) => (req.firebaseUser?.uid ? `uid:${req.firebaseUser.uid}` : `ip:${req.ip}`);

/**
 * A fresh set of limiters per app instance (keeps tests isolated).
 *
 * The default store is in-memory, which is correct for a single server instance.
 * If you run more than one instance, plug in a shared store (e.g. rate-limit-redis)
 * here, or each instance will count separately.
 */
export const createLimiters = () => ({
	global: rateLimit({
		windowMs: MINUTE,
		limit: env.RATE_LIMIT_GLOBAL_PER_MIN,
		standardHeaders: "draft-7",
		legacyHeaders: false,
		handler: json429("Too many requests, please slow down."),
	}),
	// Each setup triggers several paid AI calls and a file upload.
	interviewSetup: rateLimit({
		windowMs: HOUR,
		limit: env.RATE_LIMIT_INTERVIEW_SETUP_PER_HOUR,
		keyGenerator: userOrIp,
		standardHeaders: "draft-7",
		legacyHeaders: false,
		handler: json429("Interview creation limit reached. Please try again later."),
	}),
	// Each answer triggers an AI evaluation.
	answers: rateLimit({
		windowMs: MINUTE,
		limit: env.RATE_LIMIT_ANSWERS_PER_MIN,
		keyGenerator: userOrIp,
		standardHeaders: "draft-7",
		legacyHeaders: false,
		handler: json429("You are submitting answers too quickly."),
	}),
	contact: rateLimit({
		windowMs: HOUR,
		limit: env.RATE_LIMIT_CONTACT_PER_HOUR,
		standardHeaders: "draft-7",
		legacyHeaders: false,
		handler: json429("Too many messages. Please try again later."),
	}),
});
