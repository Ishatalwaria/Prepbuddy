import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import env from "./config/env.js";
import { isDBConnected } from "./config/db.js";
import { isFirebaseReady } from "./config/firebase.js";
import { createLimiters } from "./middleware/rateLimit.js";
import { Sentry, sentryEnabled } from "./config/sentry.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import { authRouter } from "./routes/authRoutes.js";
import { interviewRouter } from "./routes/interviewRoutes.js";
import { reportRouter } from "./routes/reportRoutes.js";
import { contactRouter } from "./routes/contactRoutes.js";
import { userRouter } from "./routes/userRoutes.js";

export const createApp = () => {
	const app = express();
	const limiters = createLimiters();

	// Behind Render/Railway/etc. the client IP is in X-Forwarded-For. Without this,
	// every user would share the proxy's IP and hit the rate limit together.
	app.set("trust proxy", env.TRUST_PROXY);
	app.disable("x-powered-by");

	app.use(helmet());
	app.use(
		cors({
			origin(origin, cb) {
				// Requests with no Origin (curl, health checks, server-to-server) are allowed;
				// they carry no browser cookies, and every data route still requires a token.
				if (!origin || env.CLIENT_ORIGINS.includes(origin)) return cb(null, true);
				return cb(null, false);
			},
			methods: ["GET", "POST", "PUT", "DELETE"],
			allowedHeaders: ["Content-Type", "Authorization"],
			maxAge: 600,
		})
	);
	app.use(compression());
	app.use(express.json({ limit: "100kb" }));
	app.use(limiters.global);

	app.get("/api/health", (_req, res) => {
		const db = isDBConnected();
		res.status(db ? 200 : 503).json({ ok: db, db, auth: isFirebaseReady() });
	});

	app.use("/api/auth", authRouter());
	app.use("/api/interview", interviewRouter(limiters));
	app.use("/api/report", reportRouter());
	app.use("/api/contact", contactRouter(limiters));
	app.use("/api/user", userRouter());

	app.use(notFoundHandler);
	// Reports unexpected (5xx) errors to Sentry, then our handler formats the response.
	if (sentryEnabled()) Sentry.setupExpressErrorHandler(app);
	app.use(errorHandler);
	return app;
};
