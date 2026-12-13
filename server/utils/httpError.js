/** An error that carries an HTTP status and a message that is safe to show the client. */
export class HttpError extends Error {
	constructor(status, message, details) {
		super(message);
		this.status = status;
		this.expose = true;
		if (details) this.details = details;
	}
}

export const badRequest = (msg = "Bad request", details) => new HttpError(400, msg, details);
export const unauthorized = (msg = "Authentication required") => new HttpError(401, msg);
export const forbidden = (msg = "Forbidden") => new HttpError(403, msg);
export const notFound = (msg = "Not found") => new HttpError(404, msg);
export const conflict = (msg = "Conflict") => new HttpError(409, msg);
export const serviceUnavailable = (msg = "Service unavailable") => new HttpError(503, msg);
