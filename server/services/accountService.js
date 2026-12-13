import Interview from "../models/InterviewModel.js";
import Job from "../models/JobModel.js";
import KnowledgeChunk from "../models/KnowledgeChunk.js";
import Report from "../models/ReportModel.js";
import User from "../models/UserModel.js";
import { deleteFirebaseUser } from "../config/firebase.js";
import { deleteAssets } from "../utils/cloudinary.js";
import { deleteUserChunks } from "./rag/index.js";

/** Everything stored about a user, for the "Download my data" button (GDPR-style access). */
export const exportUserData = async (user) => {
	const [interviews, reports] = await Promise.all([
		Interview.find({ user_id: user._id }).select("-resume_public_id").lean(),
		Report.find({ userId: user._id }).lean(),
	]);
	const profile = user.toObject({ versionKey: false });
	delete profile.resume_public_id;
	delete profile.avatar_public_id;
	return {
		exported_at: new Date().toISOString(),
		profile,
		interviews,
		reports,
	};
};

/**
 * Permanently deletes the account: app data, stored files, indexed resume chunks,
 * and finally the Firebase login. Order matters: data first, so a failure part-way
 * never leaves a login that points at half-deleted data.
 */
export const deleteAccount = async (user) => {
	const interviews = await Interview.find({ user_id: user._id }).select("resume_public_id").lean();
	const resumes = [user.resume_public_id, ...interviews.map((i) => i.resume_public_id)].filter(Boolean);
	const avatars = [user.avatar_public_id].filter(Boolean);

	await Promise.all([
		Report.deleteMany({ userId: user._id }),
		Interview.deleteMany({ user_id: user._id }),
		deleteUserChunks(user._id),
		// Queued grading jobs hold copies of answers: remove them too.
		Job.deleteMany({ "payload.userId": String(user._id) }),
	]);
	await deleteAssets({ resumes: [...new Set(resumes)], avatars });
	await User.deleteOne({ _id: user._id });

	try {
		await deleteFirebaseUser(user.firebase_user_id);
	} catch (err) {
		// The app data is already gone. A leftover login would just start a fresh, empty account.
		if (err?.code !== "auth/user-not-found") console.error("Firebase user deletion failed:", err?.message || err);
	}

	// Sanity check for the tests and logs: nothing owned by this user may remain.
	const leftovers = await KnowledgeChunk.countDocuments({ owner_key: String(user._id) });
	if (leftovers) console.error(`Account deletion left ${leftovers} knowledge chunks for ${user._id}`);
};
