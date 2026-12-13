import { describe, expect, it } from "vitest";
import { bandError, loadCases, runGradingEval } from "../evals/gradingEval.js";
import { fallbackScore } from "../services/fallbacks.js";

const cases = [
	{ id: "good", q: "a", band: [70, 100] },
	{ id: "bad", q: "a", band: [0, 20], mustBeLow: true },
	{ id: "other", q: "b", band: [40, 60] },
];

describe("grading eval harness", () => {
	it("computes band, ranking and adversarial metrics", async () => {
		const scores = { good: 80, bad: 50, other: 45 };
		const { metrics, misranked } = await runGradingEval(cases, async (c) => ({ score: scores[c.id] }));
		expect(metrics.bandAccuracy).toBeCloseTo(2 / 3, 3);
		expect(metrics.meanBandError).toBe(10); // only "bad" is 30 points outside its band: 30 / 3
		expect(metrics.rankingAccuracy).toBe(1); // good (80) > bad (50)
		expect(metrics.adversarialPass).toBe(0); // bad scored 50 > 30
		expect(misranked).toEqual([]);
		expect(metrics.consistency).toBeNull();
	});

	it("detects mis-ranking and measures consistency across repeats", async () => {
		let n = 0;
		const grade = async (c) => ({ score: c.id === "good" ? 10 : 15 + (n++ % 2) * 10 });
		const { metrics, misranked } = await runGradingEval(cases, grade, { repeats: 2, concurrency: 1 });
		expect(metrics.rankingAccuracy).toBe(0);
		expect(misranked[0]).toMatch(/^good/);
		expect(metrics.consistency).toBeGreaterThan(0);
	});

	it("measures band distance", () => {
		expect(bandError(50, [60, 80])).toBe(10);
		expect(bandError(70, [60, 80])).toBe(0);
		expect(bandError(90, [60, 80])).toBe(10);
	});
});

describe("offline grader quality (regression guard)", () => {
	it("keeps its measured accuracy on the labelled set", async () => {
		const labelled = await loadCases();
		expect(labelled.length).toBeGreaterThanOrEqual(20);
		const { metrics } = await runGradingEval(labelled, async (c) =>
			fallbackScore({ userAnswer: c.answer, preferredAnswer: c.preferredAnswer })
		);
		// Baseline measured when the scorer was last changed: see README "Measuring the grader".
		expect(metrics.bandAccuracy).toBeGreaterThanOrEqual(0.8);
		expect(metrics.rankingAccuracy).toBeGreaterThanOrEqual(0.9);
		expect(metrics.adversarialPass).toBe(1);
	});
});
