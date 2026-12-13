import { afterAll, afterEach, beforeAll, vi } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

// Fake Firebase: "valid-<uid>" authenticates as <uid> with a verified email;
// "unverified-<uid>" is an email/password account whose email is not verified yet.
export const deletedFirebaseUsers = [];
vi.mock("../config/firebase.js", () => ({
	initFirebase: () => true,
	isFirebaseReady: () => true,
	verifyIdToken: async (token) => {
		const m = /^(valid|unverified)-(.+)$/.exec(token);
		if (!m) throw new Error("invalid token");
		const uid = m[2];
		return {
			uid,
			email: `${uid}@test.dev`,
			name: `User ${uid}`,
			email_verified: m[1] === "valid",
			firebase: { sign_in_provider: "password" },
		};
	},
	deleteFirebaseUser: async (uid) => {
		deletedFirebaseUsers.push(uid);
	},
}));

let mongo;

beforeAll(async () => {
	mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
	const { connectDB } = await import("../config/db.js");
	await connectDB(mongo.getUri());
	// Build unique indexes before tests rely on them.
	const models = await Promise.all([
		import("../models/UserModel.js"),
		import("../models/InterviewModel.js"),
		import("../models/ReportModel.js"),
		import("../models/JobModel.js"),
	]);
	await Promise.all(models.map((m) => m.default.init()));
});

afterEach(async () => {
	const collections = await mongoose.connection.db.collections();
	await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(async () => {
	await mongoose.disconnect();
	await mongo?.stop();
});
