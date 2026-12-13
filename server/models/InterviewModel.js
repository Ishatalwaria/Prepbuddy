import mongoose from "mongoose";
import { ownerScoped } from "./plugins/ownerScoped.js";

export const INTERVIEW_TYPES = ["technical", "behavioral", "mixed"];
export const EXPERIENCE_LEVELS = ["fresher", "junior", "mid", "senior"];

const interviewSchema = new mongoose.Schema({
	user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
	interview_name: { type: String, required: true, trim: true, maxlength: 120 },
	// What the user asked for. The AI may return fewer, so use questions.length for progress.
	num_of_questions: { type: Number, required: true, default: 3, min: 1, max: 10 },
	interview_type: { type: String, enum: INTERVIEW_TYPES, required: true },
	company_name: { type: String, trim: true, maxlength: 120 },
	company_description: { type: String, trim: true, maxlength: 2000 },
	role: { type: String, required: true, trim: true, maxlength: 120 },
	experience_level: { type: String, enum: EXPERIENCE_LEVELS, default: "fresher" },
	job_description: { type: String, trim: true, maxlength: 5000 },
	focus_area: { type: String, trim: true, maxlength: 500 },
	resume_public_id: { type: String, default: null },
	resume_summary: { type: String, default: null },
	questions: {
		type: [
			{
				question: { type: String, required: true, trim: true },
				// Never sent to the client while the interview is in progress.
				preferred_answer: { type: String, required: true, trim: true },
			},
		],
		// Empty only while the questions are being generated in the background.
		validate: [
			function hasQuestions(q) {
				return q.length > 0 || this.status === "preparing";
			},
			"An interview needs at least one question",
		],
	},
	// "ai", "partial" (AI plus offline filler) or "fallback" (AI unavailable: standard questions).
	questions_source: { type: String, enum: ["ai", "partial", "fallback"] },
	// preparing (questions being generated in the background) -> in_progress -> completed
	status: { type: String, enum: ["preparing", "in_progress", "completed"], default: "in_progress" },
	// Parsed resume text, kept only until the background job has summarised and indexed it.
	resume_text: { type: String, default: null, select: false },
	created_at: { type: Date, default: Date.now },
});

interviewSchema.index({ user_id: 1, created_at: -1 });
interviewSchema.plugin(ownerScoped, { field: "user_id" });

/** Safe representation for the client: never includes preferred answers. */
interviewSchema.methods.toPublic = function toPublic(extra = {}) {
	const obj = this.toObject({ versionKey: false });
	obj.questions = obj.questions.map(({ _id, question }) => ({ _id, question }));
	delete obj.resume_public_id;
	delete obj.resume_text;
	return { ...obj, ...extra };
};

const Interview = mongoose.model("Interview", interviewSchema);
export default Interview;
