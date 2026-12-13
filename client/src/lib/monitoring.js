import * as Sentry from "@sentry/react";

/**
 * Error tracking (Sentry). Enabled only when VITE_SENTRY_DSN is set.
 * Privacy: no IP/cookies (sendDefaultPii: false), no session replay, and the user
 * is identified only by an opaque id, never by name or email.
 */
const dsn = import.meta.env.VITE_SENTRY_DSN;

export const initMonitoring = () => {
	if (!dsn) return;
	Sentry.init({
		dsn,
		environment: import.meta.env.MODE,
		release: import.meta.env.VITE_APP_VERSION,
		sendDefaultPii: false,
		tracesSampleRate: 0,
		// Noise that isn't actionable.
		ignoreErrors: ["ResizeObserver loop limit exceeded", "ResizeObserver loop completed with undelivered notifications", /^Network Error$/],
	});
};

export const setErrorTrackingUser = (firebaseUser) => {
	if (!dsn) return;
	Sentry.setUser(firebaseUser ? { id: firebaseUser.uid } : null);
};

export const reportError = (error, context) => {
	if (dsn) Sentry.captureException(error, context ? { extra: context } : undefined);
	else console.error(error);
};

export { Sentry };
