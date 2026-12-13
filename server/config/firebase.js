// firebase-admin v14 removed the namespaced API (admin.apps, admin.auth()); use the modular one.
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import env from "./env.js";

const readServiceAccount = () => {
	if (env.FIREBASE_SERVICE_ACCOUNT_BASE64) {
		return JSON.parse(Buffer.from(env.FIREBASE_SERVICE_ACCOUNT_BASE64, "base64").toString("utf8"));
	}
	if (env.FIREBASE_SERVICE_ACCOUNT) {
		return JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
	}
	return null;
};

/*
 * End-to-end tests (E2E_AUTH_STUB=true, never in production) sign in with unsigned
 * tokens shaped like Firebase ID tokens ("<header>.<payload>.e2e"), so the browser
 * flow can run without a real Firebase project. See client/e2e/support/auth.js.
 */
const stubClaims = (token) => {
	const [, payload, signature] = String(token).split(".");
	if (signature !== "e2e" || !payload) throw new Error("invalid token");
	const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
	if (!claims.sub || claims.exp * 1000 < Date.now()) throw new Error("invalid token");
	return {
		...claims,
		uid: claims.sub,
		email_verified: claims.email_verified ?? true,
		firebase: { sign_in_provider: "password" },
	};
};

export const isFirebaseReady = () => env.E2E_AUTH_STUB || getApps().length > 0;

export const initFirebase = () => {
	if (isFirebaseReady()) return true;
	let serviceAccount;
	try {
		serviceAccount = readServiceAccount();
	} catch {
		throw new Error(
			"Firebase service account is not valid JSON. Use FIREBASE_SERVICE_ACCOUNT_BASE64 (base64 of the downloaded key file)."
		);
	}
	if (!serviceAccount) return false;
	initializeApp({ credential: cert(serviceAccount) });
	return true;
};

/** Verifies a Firebase ID token and returns its decoded claims. Throws if invalid. */
export const verifyIdToken = async (token) =>
	env.E2E_AUTH_STUB ? stubClaims(token) : getAuth().verifyIdToken(token, env.FIREBASE_CHECK_REVOKED);

/** Permanently deletes the Firebase Authentication account. */
export const deleteFirebaseUser = async (uid) => (env.E2E_AUTH_STUB ? undefined : getAuth().deleteUser(uid));
