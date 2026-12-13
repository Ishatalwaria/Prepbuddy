import { isFirebaseReady, verifyIdToken } from "../config/firebase.js";
import User from "../models/UserModel.js";
import env from "../config/env.js";
import { forbidden, serviceUnavailable, unauthorized } from "../utils/httpError.js";

const BEARER = /^Bearer\s+([A-Za-z0-9._-]+)$/;

/** Verifies the Firebase ID token in the Authorization header and sets req.firebaseUser. */
export const requireAuth = async (req, _res, next) => {
	if (!isFirebaseReady()) throw serviceUnavailable("Authentication service is not configured");

	const match = BEARER.exec(req.headers.authorization || "");
	if (!match) throw unauthorized();

	try {
		req.firebaseUser = await verifyIdToken(match[1]);
	} catch {
		throw unauthorized("Invalid or expired token");
	}
	next();
};

/**
 * Loads the app's own user record for the authenticated Firebase user into req.user.
 * Creates it on first use, so a missing /auth/register call never locks someone out.
 */
export const loadUser = async (req, _res, next) => {
	req.user = await findOrCreateUser(req.firebaseUser);
	next();
};

export const findOrCreateUser = async ({ uid, email, name }) => {
	// Atomic upsert: two concurrent first requests cannot create duplicate users.
	return User.findOneAndUpdate(
		{ firebase_user_id: uid },
		{
			$setOnInsert: {
				firebase_user_id: uid,
				...(email ? { email: email.toLowerCase() } : {}),
				name: name || "Anonymous",
				tier: "basic",
			},
		},
		{ upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
	);
};

/**
 * Email/password accounts must verify their email before using AI features, so
 * throwaway addresses can't burn the AI quota. Google/GitHub sign-ins are exempt
 * (the provider vouches for the account). The client re-fetches its token after
 * verifying so the email_verified claim is current.
 */
export const requireVerifiedEmail = (req, _res, next) => {
	const claims = req.firebaseUser || {};
	const isPasswordAccount = claims.firebase?.sign_in_provider === "password";
	if (env.REQUIRE_EMAIL_VERIFICATION && isPasswordAccount && !claims.email_verified) {
		throw forbidden("Please verify your email address first. Check your inbox for the verification link.");
	}
	next();
};

/** requireAuth + loadUser, for routes that need the user record. */
export const authenticated = [requireAuth, loadUser];
