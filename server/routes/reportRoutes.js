import express from "express";
import { z } from "zod";
import Report from "../models/ReportModel.js";
import { authenticated } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { notFound } from "../utils/httpError.js";

const idParam = z.object({ interviewId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid interview id") });
const listQuery = z.object({
	limit: z.coerce.number().int().min(1).max(100).default(50),
	page: z.coerce.number().int().min(1).default(1),
});

export const reportRouter = () => {
	const router = express.Router();
	router.use(authenticated);

	router.get("/", validate(listQuery, "query"), async (req, res) => {
		const { limit, page } = req.valid.query;
		const reports = await Report.find({ userId: req.user._id, completedAt: { $ne: null } })
			.select("-answers")
			// Scoped join: the owner guard requires user_id on the Interview lookup too.
			.populate({ path: "interviewId", select: "interview_name role interview_type created_at", match: { user_id: req.user._id } })
			.sort({ createdAt: -1 })
			.skip((page - 1) * limit)
			.limit(limit)
			.lean();
		res.json(reports);
	});

	router.get("/:interviewId", validate(idParam, "params"), async (req, res) => {
		// Scoped to the owner: another user's report is indistinguishable from a missing one.
		const report = await Report.findOne({ interviewId: req.params.interviewId, userId: req.user._id }).lean();
		if (!report) throw notFound("Report not found");
		// The preferred answers are only revealed once the interview is finished.
		if (!report.completedAt) {
			report.answers = report.answers.map(({ preferredAnswer: _omit, ...rest }) => rest);
		}
		report.answers.sort((a, b) => a.questionIndex - b.questionIndex);
		res.json(report);
	});

	return router;
};
