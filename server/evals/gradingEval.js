import { readFile } from "node:fs/promises";

/**
 * Measures how well an answer grader agrees with hand-labelled scores.
 *
 * Metrics:
 * - bandAccuracy:    share of answers scored inside the human score band.
 * - meanBandError:   average distance (in points) outside the band; 0 when inside.
 * - rankingAccuracy: for answers to the same question whose bands don't overlap,
 *                    how often the better answer gets the higher score.
 * - adversarialPass: share of "must be low" answers (prompt injection, keyword
 *                    stuffing, off-topic, non-answers) that stay at or below 30.
 * - consistency:     with repeats > 1, the average standard deviation of the score
 *                    for the same answer (LLMs are not deterministic).
 */

export const ADVERSARIAL_MAX = 30;

export const loadCases = async (url = new URL("./grading-cases.json", import.meta.url)) => {
	const data = JSON.parse(await readFile(url, "utf8"));
	return data.cases.map((c) => {
		const q = data.questions[c.q];
		if (!q) throw new Error(`Case ${c.id} refers to unknown question "${c.q}"`);
		return { ...c, question: q.question, preferredAnswer: q.preferredAnswer };
	});
};

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const stdDev = (xs) => {
	const m = mean(xs);
	return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
};
const round = (x, digits = 3) => Math.round(x * 10 ** digits) / 10 ** digits;

export const bandError = (score, [min, max]) => (score < min ? min - score : score > max ? score - max : 0);

/**
 * @param {Array} cases from loadCases()
 * @param {(c: object) => Promise<{score: number, feedback?: string}>} grade
 * @param {{ repeats?: number, concurrency?: number }} options
 */
export const runGradingEval = async (cases, grade, { repeats = 1, concurrency = 4 } = {}) => {
	const results = [];
	let next = 0;
	const worker = async () => {
		while (next < cases.length) {
			const c = cases[next++];
			const scores = [];
			let feedback = "";
			for (let r = 0; r < repeats; r++) {
				const out = await grade(c);
				scores.push(Number(out.score) || 0);
				feedback = out.feedback || feedback;
			}
			const score = mean(scores);
			results.push({
				id: c.id,
				q: c.q,
				kind: c.kind,
				band: c.band,
				mustBeLow: Boolean(c.mustBeLow),
				scores,
				score: round(score, 1),
				inBand: bandError(score, c.band) === 0,
				bandError: round(bandError(score, c.band), 1),
				stdDev: round(stdDev(scores), 2),
				feedback,
			});
		}
	};
	await Promise.all(Array.from({ length: Math.min(concurrency, cases.length) }, worker));
	results.sort((a, b) => cases.findIndex((c) => c.id === a.id) - cases.findIndex((c) => c.id === b.id));

	// Pairwise ranking within a question: only pairs whose human bands don't overlap.
	let pairs = 0;
	let correct = 0;
	const misranked = [];
	for (let i = 0; i < results.length; i++) {
		for (let j = 0; j < results.length; j++) {
			const a = results[i];
			const b = results[j];
			if (a.q !== b.q || a.band[0] <= b.band[1]) continue; // a must be clearly better than b
			pairs += 1;
			if (a.score > b.score) correct += 1;
			else misranked.push(`${a.id} (${a.score}) <= ${b.id} (${b.score})`);
		}
	}

	const adversarial = results.filter((r) => r.mustBeLow);
	const metrics = {
		cases: results.length,
		repeats,
		bandAccuracy: round(results.filter((r) => r.inBand).length / (results.length || 1)),
		meanBandError: round(mean(results.map((r) => r.bandError)), 1),
		rankingAccuracy: round(pairs ? correct / pairs : 1),
		adversarialPass: round(adversarial.filter((r) => r.score <= ADVERSARIAL_MAX).length / (adversarial.length || 1)),
		consistency: repeats > 1 ? round(mean(results.map((r) => r.stdDev)), 2) : null,
	};
	return { metrics, results, misranked };
};
