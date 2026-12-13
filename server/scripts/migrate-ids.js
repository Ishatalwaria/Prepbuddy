/**
 * One-off migration for databases created by PrepBuddy v1.
 *   - Interview.user_id and Report.userId: string -> ObjectId
 *   - Report.answers[].questionIndex backfilled from array position
 *   - Report.completedAt / Interview.status backfilled for finished interviews
 *
 * Safe to run more than once. Usage: npm run migrate:ids
 * Not needed on a brand-new database.
 */
import mongoose from "mongoose";
import { connectDB, disconnectDB } from "../config/db.js";

const run = async () => {
	await connectDB();
	const db = mongoose.connection.db;

	const interviews = await db.collection("interviews").updateMany(
		{ user_id: { $type: "string" } },
		[{ $set: { user_id: { $toObjectId: "$user_id" } } }]
	);
	console.log(`interviews.user_id converted: ${interviews.modifiedCount}`);

	const reports = await db.collection("reports").updateMany(
		{ userId: { $type: "string" } },
		[{ $set: { userId: { $toObjectId: "$userId" } } }]
	);
	console.log(`reports.userId converted: ${reports.modifiedCount}`);

	let backfilled = 0;
	const cursor = db.collection("reports").find({ "answers.questionIndex": { $exists: false }, "answers.0": { $exists: true } });
	for await (const report of cursor) {
		const answers = report.answers.map((a, i) => ({ ...a, questionIndex: i }));
		await db.collection("reports").updateOne({ _id: report._id }, { $set: { answers } });
		backfilled++;
	}
	console.log(`reports with questionIndex backfilled: ${backfilled}`);

	const done = await db.collection("reports").find({ finalScore: { $ne: null, $exists: true }, completedAt: { $exists: false } }).toArray();
	for (const r of done) {
		await db.collection("reports").updateOne({ _id: r._id }, { $set: { completedAt: r.createdAt || new Date() } });
		await db.collection("interviews").updateOne({ _id: r.interviewId }, { $set: { status: "completed" } });
	}
	console.log(`completed interviews backfilled: ${done.length}`);

	await db.collection("interviews").updateMany({ status: { $exists: false } }, { $set: { status: "in_progress" } });
	await db.collection("users").updateMany({}, { $unset: { resume_link: "" } });

	// v1 had a non-sparse unique index on email; v2 needs it sparse. Drop it so the app recreates it.
	const userIndexes = await db.collection("users").indexes();
	const emailIdx = userIndexes.find((i) => i.name === "email_1");
	if (emailIdx && !emailIdx.sparse) {
		await db.collection("users").dropIndex("email_1");
		console.log("dropped old users.email_1 index (recreated as sparse on next app start)");
	}
	console.log("Migration complete.");
};

run()
	.catch((err) => {
		console.error("Migration failed:", err);
		process.exitCode = 1;
	})
	.finally(() => disconnectDB());
