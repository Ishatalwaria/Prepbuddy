import mongoose from "mongoose";
import { ownerScoped } from "./plugins/ownerScoped.js";

const reportSchema = new mongoose.Schema({
	// One report per interview; the unique index also stops duplicate reports under concurrency.
	interviewId: { type: mongoose.Schema.Types.ObjectId, ref: "Interview", required: true, unique: true },
	userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
	answers: [
		{
			questionIndex: { type: Number, required: true },
			question: String,
			userAnswer: String,
			preferredAnswer: String,
			score: { type: Number, min: 0, max: 100 },
			feedback: String,
			// Knowledge-base topics retrieved (RAG) to ground this evaluation.
			references: [String],
			// Grading runs in a background job: pending -> done (or failed after retries).
			// Defaults to "done" so reports created before the queue existed stay valid.
			evaluation: { type: String, enum: ["pending", "done", "failed"], default: "done" },
			// Who produced the score: the LLM, the offline keyword grader (only after the AI
			// failed on every retry, or when no API key is set), or a rule (empty answer).
			gradedBy: { type: String, enum: ["ai", "heuristic", "rule"] },
		},
	],
	finalScore: { type: Number, default: null },
	summary: String,
	areaOfImprovement: [String],
	strengths: [String],
	// "ai" or "heuristic": whether the summary came from the LLM or the offline fallback.
	summaryBy: { type: String, enum: ["ai", "heuristic"] },
	completedAt: { type: Date, default: null },
	createdAt: { type: Date, default: Date.now },
});

reportSchema.index({ userId: 1, createdAt: -1 });
reportSchema.plugin(ownerScoped, { field: "userId" });

const Report = mongoose.model("Report", reportSchema);
export default Report;
