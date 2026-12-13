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

export const isFirebaseReady = () => getApps().length > 0;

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
export const verifyIdToken = (token) => getAuth().verifyIdToken(token, env.FIREBASE_CHECK_REVOKED);

/** Permanently deletes the Firebase Authentication account. */
export const deleteFirebaseUser = (uid) => getAuth().deleteUser(uid);
