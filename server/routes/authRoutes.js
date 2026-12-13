import express from "express";
import { findOrCreateUser, requireAuth } from "../middleware/auth.js";
import { toPublicUser } from "./userRoutes.js";

/**
 * The client calls these right after Firebase sign-in/sign-up. Both are idempotent:
 * they create the app's user record on first call and return it afterwards.
 */
export const authRouter = () => {
	const router = express.Router();

	const handler = (message) => async (req, res) => {
		const user = await findOrCreateUser(req.firebaseUser);
		res.json({ message, user: toPublicUser(user) });
	};

	router.post("/register", requireAuth, handler("Registration successful"));
	router.post("/login", requireAuth, handler("Login successful"));

	return router;
};
