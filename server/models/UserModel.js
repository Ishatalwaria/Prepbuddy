import mongoose from "mongoose";

const detail = { type: String, default: "", maxlength: 4000 };

const userSchema = new mongoose.Schema({
	firebase_user_id: { type: String, required: true, unique: true, trim: true },
	// Not every sign-in method returns an email (e.g. GitHub with a private email),
	// so it is optional; sparse keeps the unique index valid for users without one.
	email: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
	name: { type: String, required: true, trim: true, maxlength: 120 },
	avatar_url: { type: String, default: null },
	avatar_public_id: { type: String, default: null },
	// Onboarding: set once the user finishes the first-run flow.
	onboarding_completed: { type: Boolean, default: false },
	target_role: { type: String, trim: true, maxlength: 120, default: "" },
	experience_level: { type: String, enum: ["fresher", "junior", "mid", "senior"], default: "fresher" },
	tier: { type: String, enum: ["basic", "pro", "ultimate"], default: "basic", required: true },
	address: { type: String, default: "", maxlength: 300 },
	profile_links: {
		linkedin: { type: String, default: "" },
		github: { type: String, default: "" },
		portfolio: { type: String, default: "" },
	},
	// Cloudinary public_id of the latest resume (an authenticated, non-public asset).
	resume_public_id: { type: String, default: null },
	resume_updated_at: { type: Date },
	resume_summary: { type: String, default: null },
	profile_details: {
		education: detail,
		projects: detail,
		projects_links: detail,
		experience: detail,
		experience_company: detail,
		last_company: detail,
		skills: detail,
		skills_expertise: detail,
		achievements: detail,
		achievements_links: detail,
	},
	created_at: { type: Date, default: Date.now },
});

const User = mongoose.model("User", userSchema);
export default User;
