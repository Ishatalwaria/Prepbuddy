/**
 * Evaluates the answer grader against hand-labelled cases (evals/grading-cases.json).
 *
 *   npm run eval                          # grader in use (Gemini if GEMINI_API_KEY is set, else offline)
 *   npm run eval -- --offline             # force the offline keyword scorer
 *   npm run eval -- --repeats 3           # also measure consistency (LLM runs only)
 *   npm run eval -- --min-accuracy 0.8    # exit 1 below this band accuracy (for CI)
 *   npm run eval -- --rag                 # ground grading in knowledge-base notes, as production does
 *
 * --rag indexes server/knowledge into a throwaway in-memory MongoDB, so it never
 * touches a real database.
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
const rag = args.includes("--rag");
const grader = `${offline ? "offline" : "gemini"}${rag ? "-rag" : ""}`;

// Retrieval needs the knowledge base in MongoDB: use a throwaway in-memory instance.
let retrieveContext = async () => "";
let stopMongo = async () => {};
if (rag) {
	const { MongoMemoryServer } = await import("mongodb-memory-server");
	const mongoose = (await import("mongoose")).default;
	const mongo = await MongoMemoryServer.create();
	await mongoose.connect(mongo.getUri());
	const { ingestKnowledgeBase, retrieve, formatContext } = await import("../services/rag/index.js");
	await ingestKnowledgeBase();
	retrieveContext = async (question) => formatContext(await retrieve(question, { k: 3, sourceTypes: ["kb"] }));
	stopMongo = async () => {
		await mongoose.disconnect();
		await mongo.stop();
	};
}
let aiErrors = 0;

const grade = offline
	? async (c) => fallbackScore({ userAnswer: c.answer, preferredAnswer: c.preferredAnswer })
	: async (c) => {
			const args = {
				question: c.question,
				userAnswer: c.answer,
				preferredAnswer: c.preferredAnswer,
				role: "Software Engineer",
				experience_level: "fresher",
				interview_type: c.q === "conflict" ? "behavioral" : "technical",
				context: await retrieveContext(c.question),
			};
			// A silent fallback to the keyword grader would make the Gemini numbers meaningless,
			// so retry an AI error a few times and count any that still fall back.
			for (let i = 0; i < 4; i++) {
				try {
					return await analyzeAnswer({ ...args, allowFallback: false });
				} catch {
					await new Promise((r) => setTimeout(r, 5000 * (i + 1)));
				}
			}
			aiErrors += 1;
			return analyzeAnswer(args);
		};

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
if (aiErrors) console.warn(`\nWarning: ${aiErrors} answers fell back to the keyword grader after AI errors.`);
await stopMongo();

const dir = new URL("../evals/results/", import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(
	new URL(`${grader}-latest.json`, dir),
	JSON.stringify({ grader, ranAt: new Date().toISOString(), aiErrors, metrics, misranked, results }, null, 2) + "\n"
);
console.log(`\nSaved evals/results/${grader}-latest.json`);

if (metrics.bandAccuracy < minAccuracy) {
	console.error(`\nBand accuracy ${pct(metrics.bandAccuracy)} is below the required ${pct(minAccuracy)}.`);
	process.exit(1);
}
