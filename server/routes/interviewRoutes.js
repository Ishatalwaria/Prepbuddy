import express from "express";
import { z } from "zod";
import Interview, { EXPERIENCE_LEVELS, INTERVIEW_TYPES } from "../models/InterviewModel.js";
import { authenticated, requireVerifiedEmail } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { resumeUpload } from "../middleware/upload.js";
import { answeredIndexes, createInterview, getOwnedInterview, submitAnswer } from "../services/interviewService.js";

const text = (max) => z.string().trim().max(max).optional().default("");
const lowerEnum = (values, fallback) =>
	z
		.string()
		.trim()
		.toLowerCase()
		.pipe(z.enum(values))
		.optional()
		.default(fallback);

const setupSchema = z.object({
	interviewName: z.string().trim().min(1, "Interview name is required").max(120),
	numOfQuestions: z.coerce.number().int().min(1).max(10).default(3),
	interviewType: lowerEnum(INTERVIEW_TYPES, "mixed"),
	role: z.string().trim().max(120).optional().transform((v) => v || "Software Engineer"),
	experienceLevel: lowerEnum(EXPERIENCE_LEVELS, "fresher"),
	companyName: text(120),
	companyDescription: text(2000),
	jobDescription: text(5000),
	focusAt: text(500),
});

const answerSchema = z.object({
	questionId: z.coerce.number().int().min(0).max(9),
	answer: z.string().max(10000).default(""),
});

const idParam = z.object({ interviewId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid interview id") });

const listQuery = z.object({
	limit: z.coerce.number().int().min(1).max(100).default(50),
	page: z.coerce.number().int().min(1).default(1),
});

export const interviewRouter = (limiters) => {
	const router = express.Router();

	router.use(authenticated);

	router.get("/", validate(listQuery, "query"), async (req, res) => {
		const { limit, page } = req.valid.query;
		const interviews = await Interview.find({ user_id: req.user._id })
			.select("-questions -resume_public_id -resume_summary -job_description -company_description")
			.sort({ created_at: -1 })
			.skip((page - 1) * limit)
			.limit(limit)
			.lean();
		res.json(interviews);
	});

	router.post(
		"/setup",
		requireVerifiedEmail,
		limiters.interviewSetup,
		resumeUpload.single("resume"),
		validate(setupSchema),
		async (req, res) => {
			const interview = await createInterview(req.user, req.valid.body, req.file);
			// 202 Accepted: the questions are generated in the background. Poll GET /:interviewId
			// until status is "in_progress".
			res.status(202).json({ message: "Interview is being prepared", interview: interview.toPublic() });
		}
	);

	router.get("/:interviewId", validate(idParam, "params"), async (req, res) => {
		const interview = await getOwnedInterview(req.user._id, req.params.interviewId);
		res.json(interview.toPublic({ answered_question_indexes: await answeredIndexes(req.user._id, interview._id) }));
	});

	router.post(
		"/:interviewId/answer",
		requireVerifiedEmail,
		limiters.answers,
		validate(idParam, "params"),
		validate(answerSchema),
		async (req, res) => {
			const { questionId, answer } = req.valid.body;
			const result = await submitAnswer(req.user, req.params.interviewId, questionId, answer);
			// 202 Accepted: the answer is saved and grading continues in the background.
			res.status(202).json({ success: true, ...result });
		}
	);

	return router;
};
