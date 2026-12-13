import request from "supertest";
import { createApp } from "../app.js";

export const makeApp = () => createApp();

export const auth = (uid) => ({ Authorization: `Bearer valid-${uid}` });

export const setupInterview = (app, uid, overrides = {}) =>
	request(app)
		.post("/api/interview/setup")
		.set(auth(uid))
		.field("interviewName", overrides.interviewName ?? "Mock 1")
		.field("numOfQuestions", String(overrides.numOfQuestions ?? 3))
		.field("interviewType", overrides.interviewType ?? "Technical")
		.field("role", overrides.role ?? "Backend Developer")
		.field("experienceLevel", overrides.experienceLevel ?? "Fresher");
