import { describe, expect, it } from "vitest";
import { analyzeAnswer, generateQuestions, interviewSummary, summarizeResumeText } from "../services/aiService.js";
import { fallbackScore } from "../services/fallbacks.js";

describe("AI service (offline fallbacks)", () => {
	it("always returns exactly the requested number of questions", async () => {
		for (const n of [1, 3, 10]) {
			const { questions: qs } = await generateQuestions({ num_of_questions: n, interview_type: "mixed", role: "SDE", experience_level: "fresher" });
			expect(qs).toHaveLength(n);
			for (const q of qs) {
				expect(q.question.length).toBeGreaterThan(5);
				expect(q.preferred_answer.length).toBeGreaterThan(5);
			}
		}
	});

	it.each(["", "  ", "I don't know", "skip", "pass", "idk"])("scores the non-answer %j as 0 without calling the AI", async (a) => {
		const res = await analyzeAnswer({ question: "Q", userAnswer: a, preferredAnswer: "context approach trade-offs" });
		expect(res.score).toBe(0);
	});

	it("keeps scores within 0-100", () => {
		const long = "because result impact ".repeat(500);
		expect(fallbackScore({ userAnswer: long, preferredAnswer: "result impact" }).score).toBeLessThanOrEqual(100);
		expect(fallbackScore({ userAnswer: "x", preferredAnswer: "" }).score).toBeGreaterThanOrEqual(0);
	});

	it("produces a structured summary", async () => {
		const out = await interviewSummary([
			{ question: "A", score: 90, feedback: "great" },
			{ question: "B", score: 30, feedback: "weak" },
		]);
		expect(typeof out.summary).toBe("string");
		expect(Array.isArray(out.strengths)).toBe(true);
		expect(Array.isArray(out.areas)).toBe(true);
	});

	it("summarises a resume into the five sections", async () => {
		const s = await summarizeResumeText("B.Tech CSE 2024. Built a chat app. Interned at Acme. React, Node. Won a hackathon.");
		for (const label of ["Education", "Projects", "Experience", "Skills", "Achievements"]) {
			expect(s).toContain(`- ${label}:`);
		}
	});
});
