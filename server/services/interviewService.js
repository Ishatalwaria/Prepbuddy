import pdfParse from "pdf-parse/lib/pdf-parse.js";
import Interview from "../models/InterviewModel.js";
import Report from "../models/ReportModel.js";
import User from "../models/UserModel.js";
import { features } from "../config/env.js";
import { uploadResume } from "../utils/cloudinary.js";
import { badRequest, conflict, notFound } from "../utils/httpError.js";
import { isPdf } from "../middleware/upload.js";
import { analyzeAnswer, generateQuestions, interviewSummary, summarizeResumeText } from "./aiService.js";
import { formatContext, indexResume, retrieve, sourceTitles } from "./rag/index.js";
import { fallbackQuestions } from "./fallbacks.js";
import { enqueue, registerHandler } from "./queue/index.js";

// Every query below filters by the owner (user_id / userId). The ownerScoped model
// plugin enforces this: an unscoped query throws instead of leaking data.

/** Finds an interview owned by this user. Other users' interviews look like they don't exist. */
export const getOwnedInterview = async (userId, interviewId) => {
	const interview = await Interview.findOne({ _id: interviewId, user_id: userId });
	if (!interview) throw notFound("Interview not found");
	return interview;
};

/** Validates and parses the PDF and stores the file. No AI here: that runs in the background job. */
const extractResume = async (file) => {
	if (!isPdf(file.buffer)) throw badRequest("Resume must be a valid PDF file");
	let text;
	try {
		text = (await pdfParse(file.buffer)).text || "";
	} catch {
		throw badRequest("Could not read the resume PDF");
	}

	let publicId = null;
	if (features.cloudinary) {
		try {
			publicId = await uploadResume(file.buffer);
		} catch (err) {
			// Storage is a convenience; the interview can still be built from the parsed text.
			console.error("Resume upload failed:", err?.message || err);
		}
	}
	return { text, publicId };
};

/**
 * Creates the interview and returns at once with status "preparing". The slow AI
 * work (resume summary, resume indexing, retrieval, question generation) runs in a
 * background job, so a slow or failing model never holds the HTTP request open.
 * The client polls GET /api/interview/:id until the status is "in_progress".
 */
export const createInterview = async (user, input, file) => {
	let resume = { text: "", publicId: null };
	if (file) {
		resume = await extractResume(file);
		await User.updateOne(
			{ _id: user._id },
			{ $set: { resume_updated_at: new Date(), ...(resume.publicId ? { resume_public_id: resume.publicId } : {}) } }
		);
	}

	const interview = await Interview.create({
		user_id: user._id,
		interview_name: input.interviewName,
		num_of_questions: input.numOfQuestions,
		interview_type: input.interviewType,
		role: input.role,
		experience_level: input.experienceLevel,
		company_name: input.companyName,
		company_description: input.companyDescription,
		job_description: input.jobDescription,
		focus_area: input.focusAt,
		resume_public_id: resume.publicId,
		resume_text: resume.text.trim() ? resume.text : null,
		questions: [],
		status: "preparing",
	});
	await enqueue(
		JOB_TYPES.prepareInterview,
		{ interviewId: String(interview._id), userId: String(user._id) },
		{ dedupeKey: `prepare:${interview._id}` }
	);
	return interview;
};

/** Indexes of questions this user has already answered, so the client can resume after a refresh. */
export const answeredIndexes = async (userId, interviewId) => {
	const report = await Report.findOne({ interviewId, userId }, { "answers.questionIndex": 1 }).lean();
	return (report?.answers || []).map((a) => a.questionIndex).sort((a, b) => a - b);
};

const getOrCreateReport = async (interview) => {
	const query = { interviewId: interview._id, userId: interview.user_id };
	const update = { $setOnInsert: { interviewId: interview._id, userId: interview.user_id, answers: [] } };
	try {
		return await Report.findOneAndUpdate(query, update, { upsert: true, returnDocument: "after" });
	} catch (err) {
		// Two concurrent upserts: the unique index rejects one; the report now exists.
		if (err?.code === 11000) return Report.findOne(query);
		throw err;
	}
};

/**
 * Records one answer and queues it for grading. Returns immediately: the AI call
 * happens in a background job (services/queue), so a slow or failing LLM never
 * blocks the interview. Safe to retry: answering the same question twice returns
 * 409 instead of duplicating it.
 */
export const submitAnswer = async (user, interviewId, questionIndex, answerText) => {
	const interview = await getOwnedInterview(user._id, interviewId);
	if (interview.status === "completed") throw conflict("This interview is already completed");
	if (interview.status === "preparing") throw conflict("The questions are still being prepared");

	const question = interview.questions[questionIndex];
	if (!question) throw badRequest("Invalid question index");

	const report = await getOrCreateReport(interview);

	// Atomic: only pushes if no answer for this index exists yet (guards against double submits).
	const updated = await Report.findOneAndUpdate(
		{ _id: report._id, userId: user._id, "answers.questionIndex": { $ne: questionIndex } },
		{
			$push: {
				answers: {
					questionIndex,
					question: question.question,
					userAnswer: answerText,
					preferredAnswer: question.preferred_answer,
					evaluation: "pending",
				},
			},
		},
		{ returnDocument: "after" }
	);
	if (!updated) throw conflict("This question has already been answered");

	const total = interview.questions.length;
	const answered = updated.answers.length;
	const completed = answered >= total;
	if (completed) {
		// Before enqueueing the last grading job, so that job sees the interview as completed.
		await Interview.updateOne({ _id: interview._id, user_id: user._id, status: "in_progress" }, { $set: { status: "completed" } });
	}

	await enqueue(
		JOB_TYPES.evaluateAnswer,
		{ reportId: String(updated._id), userId: String(user._id), questionIndex },
		{ dedupeKey: `eval:${updated._id}:${questionIndex}` }
	);

	return { answeredCount: answered, totalQuestions: total, completed, evaluation: "queued" };
};

/* ------------------------------ Background jobs ------------------------------ */

export const JOB_TYPES = {
	prepareInterview: "prepare_interview",
	evaluateAnswer: "evaluate_answer",
	finalizeReport: "finalize_report",
};

/** Without a job context (direct calls, scripts) there is nothing to retry, so fall back. */
const isLastAttempt = (attempt, job) => !job || attempt >= (job.maxAttempts ?? 1);

const saveEvaluation = (reportId, userId, questionIndex, fields) =>
	Report.updateOne(
		// Only a still-pending answer is updated, so a retried job can't overwrite a result.
		{ _id: reportId, userId, answers: { $elemMatch: { questionIndex, evaluation: "pending" } } },
		{ $set: Object.fromEntries(Object.entries(fields).map(([k, v]) => [`answers.$.${k}`, v])) }
	);

/** Queues the report summary once every answer is graded and the interview is over. */
const finalizeIfReady = async (reportId, userId) => {
	const report = await Report.findOne({ _id: reportId, userId }).lean();
	if (!report || report.completedAt) return;
	if (report.answers.some((a) => a.evaluation === "pending")) return;
	const interview = await Interview.findOne({ _id: report.interviewId, user_id: userId }).select("status").lean();
	if (interview?.status !== "completed") return;
	await enqueue(JOB_TYPES.finalizeReport, { reportId: String(reportId), userId: String(userId) }, { dedupeKey: `finalize:${reportId}` });
};

/**
 * Job handler: grades one answer with the LLM, grounded with RAG reference notes. Idempotent.
 * An AI error throws, so the queue retries with backoff. Only the last attempt may fall
 * back to the heuristic grader, and the answer is then labelled gradedBy: "heuristic".
 */
export const evaluateAnswerJob = async ({ reportId, userId, questionIndex }, { attempt = 1, job } = {}) => {
	const report = await Report.findOne({ _id: reportId, userId }).lean();
	const answer = report?.answers.find((a) => a.questionIndex === questionIndex);
	if (!answer) return; // the report was deleted (e.g. account deletion): nothing to do
	if (answer.evaluation === "pending") {
		const interview = await Interview.findOne({ _id: report.interviewId, user_id: userId }).lean();
		if (!interview) return;
		const references = await retrieve(answer.question, { userId, k: 3, sourceTypes: ["kb"] });
		const { score, feedback, gradedBy } = await analyzeAnswer({
			question: answer.question,
			userAnswer: answer.userAnswer,
			preferredAnswer: answer.preferredAnswer,
			role: interview.role,
			experience_level: interview.experience_level,
			interview_type: interview.interview_type,
			context: formatContext(references),
			allowFallback: isLastAttempt(attempt, job),
		});
		await saveEvaluation(reportId, userId, questionIndex, {
			score,
			feedback,
			gradedBy,
			references: sourceTitles(references),
			evaluation: "done",
		});
	}
	await finalizeIfReady(reportId, userId);
};

/** After all retries failed: record that, so the report can still be completed. */
const evaluationFailed = async ({ reportId, userId, questionIndex }) => {
	await saveEvaluation(reportId, userId, questionIndex, {
		score: 0,
		feedback: "We couldn't grade this answer automatically. It isn't counted in your final score.",
		evaluation: "failed",
	});
	await finalizeIfReady(reportId, userId);
};

/** Job handler: computes the final score and AI summary. Idempotent; AI errors are retried. */
export const finalizeReportJob = async ({ reportId, userId }, { attempt = 1, job } = {}) => {
	const report = await Report.findOne({ _id: reportId, userId });
	if (!report || report.completedAt) return;
	await finalizeReport(report, { allowFallback: isLastAttempt(attempt, job) });
};

/**
 * Job handler: summarises and indexes the resume (if any), retrieves RAG context and
 * generates the questions. AI errors are retried; only the last attempt may fall back
 * to the offline question generator (recorded as questions_source: "fallback").
 * Idempotent: it only finishes an interview that is still "preparing".
 */
export const prepareInterviewJob = async ({ interviewId, userId }, { attempt = 1, job } = {}) => {
	const interview = await Interview.findOne({ _id: interviewId, user_id: userId }).select("+resume_text").lean();
	if (!interview || interview.status !== "preparing") return;
	const allowFallback = isLastAttempt(attempt, job);

	let resumeSummary = interview.resume_summary;
	if (interview.resume_text && !resumeSummary) {
		resumeSummary = await summarizeResumeText(interview.resume_text);
		// Saved now, so a retry doesn't summarise (and pay for) the resume again.
		await Interview.updateOne({ _id: interviewId, user_id: userId }, { $set: { resume_summary: resumeSummary } });
		await User.updateOne({ _id: userId }, { $set: { resume_summary: resumeSummary } });
		// Index the resume for retrieval (private to this user).
		await indexResume(userId, interview.resume_text).catch((err) => console.error("Resume indexing failed:", err?.message || err));
	}

	// RAG: ground the questions in the knowledge base, plus the user's resume only when
	// one was uploaded for this interview (a resume from an earlier interview is not used).
	const query = [interview.role, interview.focus_area, interview.job_description, interview.interview_type, interview.experience_level]
		.filter(Boolean)
		.join(". ");
	const withResume = Boolean(interview.resume_text);
	const context = await retrieve(query, { userId, k: 6, sourceTypes: withResume ? ["kb", "resume"] : ["kb"] });

	const { questions, source } = await generateQuestions(
		{
			num_of_questions: interview.num_of_questions,
			interview_type: interview.interview_type,
			role: interview.role,
			experience_level: interview.experience_level,
			company_name: interview.company_name,
			company_description: interview.company_description,
			job_description: interview.job_description,
			focus_area: interview.focus_area,
			resume_summary: resumeSummary,
			context: formatContext(context),
		},
		{ allowFallback }
	);
	await saveQuestions(interviewId, userId, questions, source);
};

const saveQuestions = (interviewId, userId, questions, source) =>
	Interview.updateOne(
		{ _id: interviewId, user_id: userId, status: "preparing" },
		{ $set: { questions, questions_source: source, status: "in_progress", resume_text: null } }
	);

/** After every retry failed (e.g. a database error): use offline questions so the user isn't stuck. */
const preparationFailed = async ({ interviewId, userId }) => {
	const interview = await Interview.findOne({ _id: interviewId, user_id: userId }).lean();
	if (!interview || interview.status !== "preparing") return;
	const { questions } = await generateQuestions({ ...interview, resume_summary: null }, { allowFallback: true }).catch(() => ({
		questions: fallbackQuestions(interview),
	}));
	await saveQuestions(interviewId, userId, questions, "fallback");
};

registerHandler(JOB_TYPES.prepareInterview, prepareInterviewJob, { onFailed: preparationFailed });
registerHandler(JOB_TYPES.evaluateAnswer, evaluateAnswerJob, { onFailed: evaluationFailed });
registerHandler(JOB_TYPES.finalizeReport, finalizeReportJob);

/**
 * Re-queues grading for answers (and question generation for interviews) left pending without a job (e.g. the process died
 * between saving the answer and enqueueing). Enqueue is idempotent, so this is safe
 * to run on every worker start.
 */
export const requeuePendingEvaluations = async () => {
	const reports = await Report.find({ "answers.evaluation": "pending" })
		.setOptions({ unscoped: true }) // system-level sweep across all users
		.select("userId answers.questionIndex answers.evaluation")
		.lean();
	let count = 0;
	for (const report of reports) {
		for (const a of report.answers.filter((x) => x.evaluation === "pending")) {
			await enqueue(
				JOB_TYPES.evaluateAnswer,
				{ reportId: String(report._id), userId: String(report.userId), questionIndex: a.questionIndex },
				{ dedupeKey: `eval:${report._id}:${a.questionIndex}` }
			);
			count += 1;
		}
	}
	// Interviews whose question-generation job was lost the same way.
	const preparing = await Interview.find({ status: "preparing" }).setOptions({ unscoped: true }).select("user_id").lean();
	for (const i of preparing) {
		await enqueue(
			JOB_TYPES.prepareInterview,
			{ interviewId: String(i._id), userId: String(i.user_id) },
			{ dedupeKey: `prepare:${i._id}` }
		);
		count += 1;
	}
	return count;
};

export const finalizeReport = async (report, { allowFallback = true } = {}) => {
	const answers = [...report.answers].sort((a, b) => a.questionIndex - b.questionIndex);
	// Answers the grader couldn't score are left out of the average instead of counting as 0.
	const graded = answers.filter((a) => a.evaluation !== "failed");
	const avg = graded.reduce((s, a) => s + (a.score || 0), 0) / (graded.length || 1);
	const { summary, strengths, areas, source } = await interviewSummary(graded.length ? graded : answers, { allowFallback });
	await Report.updateOne(
		{ _id: report._id, userId: report.userId, completedAt: null },
		{
			$set: {
				finalScore: Math.round(avg * 10) / 10,
				summary,
				strengths,
				areaOfImprovement: areas,
				summaryBy: source,
				completedAt: new Date(),
			},
		}
	);
};
