import * as Sentry from "@sentry/node";
import env from "./env.js";

/**
 * Error tracking. Off unless SENTRY_DSN is set. Only unexpected (5xx) errors are
 * reported. Request bodies, cookies and auth headers are stripped so interview
 * answers, resumes and tokens never leave the server.
 */
export const initSentry = () => {
	if (!env.SENTRY_DSN) return false;
	Sentry.init({
		dsn: env.SENTRY_DSN,
		environment: env.SENTRY_ENVIRONMENT || env.NODE_ENV,
		sendDefaultPii: false,
		tracesSampleRate: 0,
		beforeSend(event) {
			if (event.request) {
				delete event.request.data;
				delete event.request.cookies;
				if (event.request.headers) {
					delete event.request.headers.authorization;
					delete event.request.headers.cookie;
				}
			}
			return event;
		},
	});
	return true;
};

export const sentryEnabled = () => Sentry.isInitialized();

export { Sentry };
