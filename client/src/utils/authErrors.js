/**
 * Turns Firebase Auth error codes into messages a user can act on.
 * Sign-in failures deliberately don't say whether the email exists
 * (that would let anyone probe which emails have accounts).
 */
const MESSAGES = {
	"auth/invalid-credential": "Incorrect email or password.",
	"auth/wrong-password": "Incorrect email or password.",
	"auth/user-not-found": "Incorrect email or password.",
	"auth/invalid-email": "That email address doesn't look right.",
	"auth/missing-email": "Please enter your email address.",
	"auth/missing-password": "Please enter your password.",
	"auth/email-already-in-use": "An account with this email already exists. Try logging in instead.",
	"auth/weak-password": "Choose a stronger password: at least 8 characters with letters and numbers.",
	"auth/user-disabled": "This account has been disabled. Contact support if you think this is a mistake.",
	"auth/too-many-requests": "Too many attempts. Please wait a few minutes and try again.",
	"auth/network-request-failed": "Network error. Check your connection and try again.",
	"auth/popup-closed-by-user": "The sign-in window was closed before finishing.",
	"auth/cancelled-popup-request": "Only one sign-in window can be open at a time.",
	"auth/popup-blocked": "Your browser blocked the sign-in pop-up. Allow pop-ups for this site and try again.",
	"auth/account-exists-with-different-credential":
		"An account already exists with this email using a different sign-in method. Log in with that method instead.",
	"auth/unauthorized-domain": "Sign-in isn't enabled for this website address yet. Please contact support.",
	"auth/operation-not-allowed": "This sign-in method isn't enabled yet. Please use another one.",
	"auth/requires-recent-login": "For your security, please log out and log in again, then retry.",
	"auth/expired-action-code": "This link has expired. Request a new one.",
	"auth/invalid-action-code": "This link is invalid or has already been used. Request a new one.",
	"auth/internal-error": "Something went wrong on our side. Please try again.",
};

export const authErrorMessage = (err, fallback = "Something went wrong. Please try again.") => {
	if (err?.code && MESSAGES[err.code]) return MESSAGES[err.code];
	// Errors from our own API (axios) carry a server message.
	if (err?.response?.data?.error) return err.response.data.error;
	if (err?.code === "ERR_NETWORK") return "Cannot reach the server. Check your connection.";
	return fallback;
};

/** True for email/password accounts that still need to verify their email. */
export const needsEmailVerification = (user) =>
	Boolean(user && !user.emailVerified && user.providerData?.some((p) => p.providerId === "password"));
