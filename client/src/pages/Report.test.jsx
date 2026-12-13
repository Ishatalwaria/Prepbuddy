import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen } from "@testing-library/react";
import InterviewReport from "./Report";
import { renderAt } from "../test/utils";
import api from "../lib/api";

vi.mock("../lib/api", () => ({
	default: { get: vi.fn() },
	apiErrorMessage: (err, fallback) => err?.response?.data?.error || fallback,
}));
vi.mock("../utils/pdfDownload", () => ({ default: vi.fn() }));

const interview = { _id: "i1", status: "completed", questions: [{ question: "Q1" }, { question: "Q2" }] };
const answer = (questionIndex, evaluation, extra = {}) => ({ questionIndex, question: `Q${questionIndex + 1}`, userAnswer: "A", evaluation, ...extra });
const respond = (report) =>
	api.get.mockImplementation((url) => Promise.resolve({ data: url.startsWith("/report") ? report : interview }));

describe("Report page", () => {
	beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
	afterEach(() => vi.useRealTimers());

	it("shows grading progress, then the report once grading finishes", async () => {
		respond({ completedAt: null, answers: [answer(0, "done", { score: 70 }), answer(1, "pending")] });
		renderAt(<InterviewReport />, { path: "/interview/report/i1", route: "/interview/report/:interviewId" });

		expect(await screen.findByText(/grading your answers/i)).toBeInTheDocument();
		expect(screen.getByText(/1 of 2 answers graded/i)).toBeInTheDocument();

		respond({
			completedAt: "2026-12-12T10:00:00Z",
			finalScore: 75,
			summary: "Solid fundamentals.",
			strengths: ["Clear"],
			areaOfImprovement: ["Depth"],
			answers: [answer(0, "done", { score: 70, feedback: "Good" }), answer(1, "done", { score: 80, feedback: "Great" })],
		});
		await act(() => vi.advanceTimersByTimeAsync(3100));

		expect(await screen.findByText("Solid fundamentals.")).toBeInTheDocument();
		expect(screen.queryByText(/grading your answers/i)).not.toBeInTheDocument();
	});

	it("offers to resume an unfinished interview", async () => {
		api.get.mockImplementation((url) =>
			Promise.resolve({ data: url.startsWith("/report") ? { completedAt: null, answers: [] } : { ...interview, status: "in_progress" } })
		);
		renderAt(<InterviewReport />, { path: "/interview/report/i1", route: "/interview/report/:interviewId" });
		expect(await screen.findByRole("button", { name: /resume interview/i })).toBeInTheDocument();
	});

	it("explains load failures", async () => {
		api.get.mockRejectedValue({ response: { data: { error: "Report not found" } } });
		renderAt(<InterviewReport />, { path: "/interview/report/i1", route: "/interview/report/:interviewId" });
		expect(await screen.findByText("Report not found")).toBeInTheDocument();
	});
});
