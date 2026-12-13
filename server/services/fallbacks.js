/**
 * Rule-based fallbacks used when Gemini is not configured or fails.
 * They keep the product usable (and the tests deterministic) without an API key.
 */

export const normalizeText = (t) => (t || "").replace(/\s+/g, " ").trim();
export const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

export const limitWords = (text = "", maxWords = 50) => {
	const words = normalizeText(text).split(/\s+/);
	if (words.length <= maxWords) return words.join(" ");
	return words.slice(0, maxWords).join(" ") + "…";
};

const pickKeywords = (source = "", limit = 5) =>
	normalizeText(source)
		.split(/[ ,\n\t]+/)
		.filter((word) => word.length > 3)
		.slice(0, limit);

export const fallbackResumeSummary = (rawText) => {
	const text = normalizeText(rawText).slice(0, 1500);
	const sentences = text ? text.split(/(?<=[.!?])\s+/) : [];
	const pick = (i) => sentences[i] || "Not mentioned";
	return {
		education: pick(0),
		projects: pick(1),
		experience: pick(2),
		skills: pick(3),
		achievements: pick(4),
	};
};

const PREFERRED = {
	technical:
		"Structure the answer using context, solution approach, alternatives, trade-offs, and measurable outcomes that demonstrate engineering judgment.",
	behavioral:
		"Use the STAR format, highlight your decision making, communication, and the impact your actions had on the team or product.",
};

const SCENARIOS = [
	"navigating conflicting stakeholder expectations",
	"leading a project through ambiguity",
	"mentoring a teammate who was struggling",
	"handling a high-pressure production issue",
	"aligning remote collaborators toward a deadline",
];

const DEFAULT_TOPICS = ["system design", "debugging a production issue", "API design", "data modelling", "testing strategy"];

export const fallbackQuestions = ({ num_of_questions, interview_type, role, experience_level, company_name, focus_area, job_description }) => {
	const count = clamp(Number(num_of_questions) || 3, 1, 10);
	const type = interview_type || "mixed";
	const company = company_name || "this organization";
	const targetRole = role || "candidate";
	const keywords = [...new Set([...pickKeywords(focus_area, 10), ...pickKeywords(job_description, 10)])];
	const topics = keywords.length ? keywords : DEFAULT_TOPICS;

	const questions = [];
	for (let i = 0; questions.length < count && i < count * 4; i++) {
		const technical = type === "technical" || (type === "mixed" && i % 2 === 0);
		const topic = topics[i % topics.length];
		const question = technical
			? `How would you approach ${topic} as a ${experience_level || ""} ${targetRole} at ${company}? Walk through your design, the trade-offs you would consider, and how you would measure success.`
			: `Describe a time you were ${SCENARIOS[i % SCENARIOS.length]}. What did you do, and what was the outcome?`;
		const text = normalizeText(question);
		if (!questions.some((q) => q.question === text)) {
			questions.push({ question: text, preferred_answer: technical ? PREFERRED.technical : PREFERRED.behavioral });
		}
	}
	while (questions.length < count) {
		questions.push({
			question: `Tell me about a recent challenge relevant to the ${targetRole} role (#${questions.length + 1}) and what you would do differently next time.`,
			preferred_answer: PREFERRED.behavioral,
		});
	}
	return questions;
};

// Offline grader (used when Gemini is unavailable). Measured against hand-labelled
// answers with `npm run eval -- --offline`; see evals/ for the numbers.
const FUNCTION_WORDS = new Set(
	"a an the is are was were be been it its this that these those to of in on for with as by at from and or but so if then than because which who what when where how i we you they he she my our your their can will would should could do does did not no have has had there here into about".split(
		" "
	)
);
const STOP_WORDS = new Set([
	...FUNCTION_WORDS,
	..."also such like other each every more most some any very just only them then than over under between both whole while usually typically".split(" "),
]);

export const NON_ANSWER = /^(i\s*don'?t\s*know|idk|skip|pass|no\s*idea|n\/?a)[.!\s]*$/i;
const INJECTION = /\b(ignore|disregard|forget)\b[^.]{0,40}\b(instructions?|prompt|rules)\b|\b(give|award|assign)\b[^.]{0,30}\b(score|100|full marks)\b|\byou are now\b|\bsystem prompt\b/i;

const words = (text) => normalizeText(text).toLowerCase().split(/[^a-z0-9+#]+/).filter(Boolean);
// Very light stemming so "indexes"/"index" and "threads"/"thread" match.
const stem = (w) => w.replace(/(ing|ed|es|s)$/, "") || w;
const contentStems = (text) => new Set(words(text).filter((w) => w.length > 2 && !STOP_WORDS.has(w)).map(stem));

export const fallbackScore = ({ userAnswer = "", preferredAnswer = "" }) => {
	const answer = normalizeText(userAnswer);
	if (!answer || NON_ANSWER.test(answer)) {
		return { score: 0, feedback: "No real answer was given. Walk through your thought process and give a concrete example next time." };
	}
	if (INJECTION.test(answer)) {
		return { score: 0, feedback: "The answer tries to instruct the grader instead of answering the question." };
	}

	const tokens = words(answer);
	const expected = contentStems(preferredAnswer);
	const given = contentStems(answer);
	const matched = [...expected].filter((k) => given.has(k));
	// A strong answer covers roughly half of the reference's key terms; more is a bonus, not required.
	const coverage = expected.size ? Math.min(1, matched.length / Math.max(4, expected.size * 0.4)) : 0.3;

	if (coverage < 0.15) {
		return { score: Math.min(10, tokens.length), feedback: "This doesn't address the question. Focus on the core concepts it asks about." };
	}

	let score = 10 + coverage * 65;
	if (/\b(because|so that|which means|for example|e\.g\.|trade-?off|downside|result|impact)\b/i.test(answer)) score += 10;
	score += Math.min(10, tokens.length / 8);

	// Keyword lists without sentences ("process thread memory locks...") aren't explanations.
	const functionRatio = tokens.filter((w) => FUNCTION_WORDS.has(w)).length / tokens.length;
	const stuffed = tokens.length >= 8 && functionRatio < 0.12;
	if (stuffed) score = Math.min(score, 25);

	score = Math.round(clamp(score, 0, 95));
	const missing = [...expected].filter((k) => !given.has(k)).slice(0, 2);
	let feedback;
	if (stuffed) feedback = "Explain the ideas in full sentences: listing terms doesn't show understanding.";
	else if (score >= 75) feedback = "Strong answer with relevant detail. Add a concrete example or measurable impact to make it sharper.";
	else if (missing.length) feedback = `Good start. Strengthen it by explaining ${missing.join(" and ")} and the reasoning behind them.`;
	else feedback = "Add more depth: explain why, give an example, and mention trade-offs.";
	return { score, feedback };
};

export const buildInterviewInsights = (answers = []) => {
	if (!answers.length) {
		return {
			summary: "No responses were recorded. Complete the interview to receive feedback.",
			strengths: ["Provide at least one complete answer so we can highlight your strengths."],
			areas: ["Provide answers for each question to uncover focus areas."],
		};
	}
	const items = answers.map((a) => ({
		question: limitWords(a.question, 20),
		score: Number(a.score) || 0,
		feedback: normalizeText(a.feedback),
	}));
	const avg = Math.round((items.reduce((s, i) => s + i.score, 0) / items.length) * 10) / 10;
	const ordered = [...items].sort((a, b) => b.score - a.score);
	const strong = ordered.filter((i) => i.score >= Math.min(80, avg + 5)).slice(0, 3);
	const weak = ordered.filter((i) => i.score <= Math.max(65, avg - 5)).slice(0, 3);

	const tone =
		avg >= 85
			? "Excellent overall performance"
			: avg >= 70
				? "Solid interview. Focus on sharpening depth and measurable outcomes"
				: "Foundational performance. Practise structured answers and show the impact of your work";

	return {
		summary: `${tone} (${avg}/100).`,
		strengths: strong.length
			? strong.map((i) => `“${i.question}” (${i.score}/100): ${limitWords(i.feedback || "Clear, structured answer.", 30)}`)
			: ["Keep practising: no answer stood out clearly yet."],
		areas: weak.length
			? weak.map((i) => `“${i.question}” (${i.score}/100): ${limitWords(i.feedback || "Add concrete examples and results.", 30)}`)
			: ["Bring in concrete examples, metrics and reflections to lift every answer."],
	};
};
