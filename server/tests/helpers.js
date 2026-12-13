import request from "supertest";
import { createApp } from "../app.js";
import { drainQueue } from "../services/queue/index.js";

export const makeApp = () => createApp();

export const auth = (uid) => ({ Authorization: `Bearer valid-${uid}` });

const postSetup = (app, uid, overrides) =>
	request(app)
		.post("/api/interview/setup")
		.set(auth(uid))
		.field("interviewName", overrides.interviewName ?? "Mock 1")
		.field("numOfQuestions", String(overrides.numOfQuestions ?? 3))
		.field("interviewType", overrides.interviewType ?? "Technical")
		.field("role", overrides.role ?? "Backend Developer")
		.field("experienceLevel", overrides.experienceLevel ?? "Fresher");

/**
 * Sets up an interview the way the client does: POST /setup (202, "preparing"), let the
 * background job generate the questions, then GET the ready interview. The response's
 * body.interview is the ready interview; body.setup is the original 202 body.
 * Pass { raw: true } to get the bare POST response. .attach()/.field() still work.
 */
export const setupInterview = (app, uid, overrides = {}) => {
	const wrap = (req) => ({
		attach: (...args) => wrap(req.attach(...args)),
		field: (...args) => wrap(req.field(...args)),
		then: (resolve, reject) =>
			req
				.then(async (res) => {
					if (overrides.raw || res.status !== 202) return res;
					await drainQueue();
					const ready = await request(app).get(`/api/interview/${res.body.interview._id}`).set(auth(uid));
					res.body = { ...res.body, setup: res.body, interview: ready.body };
					return res;
				})
				.then(resolve, reject),
	});
	return wrap(postSetup(app, uid, overrides));
};
