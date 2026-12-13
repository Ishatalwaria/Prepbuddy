/**
 * Evaluates the answer grader against hand-labelled cases (evals/grading-cases.json).
 *
 *   npm run eval                          # grader in use (Gemini if GEMINI_API_KEY is set, else offline)
 *   npm run eval -- --offline             # force the offline keyword scorer
 *   npm run eval -- --repeats 3           # also measure consistency (LLM runs only)
 *   npm run eval -- --min-accuracy 0.8    # exit 1 below this band accuracy (for CI)
 *
 * Results are written to evals/results/<grader>-latest.json.
 * Each case is one Gemini call per repeat: 20 cases x 3 repeats = 60 calls.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { features } from "../config/env.js";
import { analyzeAnswer } from "../services/aiService.js";
import { fallbackScore } from "../services/fallbacks.js";
import { loadCases, runGradingEval } from "../evals/gradingEval.js";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i === -1 ? fallback : args[i + 1];
};
const offline = args.includes("--offline") || !features.ai;
const repeats = Number(flag("repeats", 1));
const minAccuracy = Number(flag("min-accuracy", 0));
const grader = offline ? "offline" : "gemini";

const grade = offline
	? async (c) => fallbackScore({ userAnswer: c.answer, preferredAnswer: c.preferredAnswer })
	: async (c) =>
			analyzeAnswer({
				question: c.question,
				userAnswer: c.answer,
				preferredAnswer: c.preferredAnswer,
				role: "Software Engineer",
				experience_level: "fresher",
				interview_type: c.q === "conflict" ? "behavioral" : "technical",
			});

const cases = await loadCases();
console.log(`Grading ${cases.length} labelled answers with the ${grader} grader (repeats: ${repeats})...\n`);
const { metrics, results, misranked } = await runGradingEval(cases, grade, { repeats, concurrency: offline ? 8 : 2 });

const pad = (s, n) => String(s).padEnd(n);
console.log(`${pad("case", 20)}${pad("kind", 19)}${pad("expected", 11)}${pad("score", 8)}result`);
for (const r of results) {
	const verdict = r.inBand ? "ok" : `off by ${r.bandError}`;
	console.log(`${pad(r.id, 20)}${pad(r.kind, 19)}${pad(`${r.band[0]}-${r.band[1]}`, 11)}${pad(r.score, 8)}${verdict}`);
}
const pct = (x) => `${Math.round(x * 100)}%`;
console.log(`
Band accuracy     ${pct(metrics.bandAccuracy)}   (score inside the human band)
Mean band error   ${metrics.meanBandError} points
Ranking accuracy  ${pct(metrics.rankingAccuracy)}   (better answer scored higher)
Adversarial pass  ${pct(metrics.adversarialPass)}   (injection / stuffing / off-topic stay <= 30)${
	metrics.consistency === null ? "" : `\nConsistency       ±${metrics.consistency} points (avg std dev across repeats)`
}`);
if (misranked.length) console.log(`\nMis-ranked pairs:\n  ${misranked.join("\n  ")}`);

const dir = new URL("../evals/results/", import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(
	new URL(`${grader}-latest.json`, dir),
	JSON.stringify({ grader, ranAt: new Date().toISOString(), metrics, misranked, results }, null, 2) + "\n"
);
console.log(`\nSaved evals/results/${grader}-latest.json`);

if (metrics.bandAccuracy < minAccuracy) {
	console.error(`\nBand accuracy ${pct(metrics.bandAccuracy)} is below the required ${pct(minAccuracy)}.`);
	process.exit(1);
}
