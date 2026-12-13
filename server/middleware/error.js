import multer from "multer";
import mongoose from "mongoose";
import { isProduction } from "../config/env.js";

export const notFoundHandler = (req, res) => {
	res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` });
};

// Express 5 forwards rejected promises from async handlers here automatically.
// The 4-argument signature is what marks this as an error handler.
export const errorHandler = (err, req, res, _next) => {
	let status = err.status || err.statusCode || 500;
	let message = err.expose ? err.message : "Internal server error";
	let details = err.expose ? err.details : undefined;

	if (err instanceof multer.MulterError) {
		status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
		message = err.code === "LIMIT_FILE_SIZE" ? "File is too large" : "Invalid file upload";
	} else if (err instanceof mongoose.Error.CastError) {
		status = 400;
		message = "Invalid id";
	} else if (err instanceof mongoose.Error.ValidationError) {
		status = 400;
		message = "Invalid data";
		details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
	} else if (err.type === "entity.too.large") {
		status = 413;
		message = "Request body is too large";
	} else if (err.type === "entity.parse.failed") {
		status = 400;
		message = "Malformed JSON";
	}

	if (status >= 500) {
		console.error(`[${req.method} ${req.originalUrl}]`, err);
	}

	res.status(status).json({
		error: message,
		...(details ? { details } : {}),
		...(!isProduction && status >= 500 ? { debug: err.message } : {}),
	});
};
