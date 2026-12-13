import { badRequest } from "../utils/httpError.js";

/**
 * Validates req[source] against a zod schema and replaces it with the parsed value.
 * Usage: router.post("/", validate(schema), handler)
 */
export const validate =
	(schema, source = "body") =>
	(req, _res, next) => {
		const result = schema.safeParse(req[source] ?? {});
		if (!result.success) {
			const details = result.error.issues.map((i) => ({
				field: i.path.join("."),
				message: i.message,
			}));
			throw badRequest("Invalid request", details);
		}
		// req.query is a getter in Express 5, so parsed values go on req.valid.
		req.valid = { ...(req.valid || {}), [source]: result.data };
		next();
	};
