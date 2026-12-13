import { createHash } from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import env, { features } from "../../config/env.js";

/**
 * Text embeddings for retrieval.
 *
 * With GEMINI_API_KEY: Google's embedding model (semantic search).
 * Without it: a deterministic local "hashing" embedder (bag of words + bigrams,
 * feature-hashed). It only matches shared vocabulary, but it keeps RAG working
 * offline and in tests at zero cost. Vectors from different models are never
 * mixed: every stored vector records which model produced it.
 */

const LOCAL_MODEL = "local-hash-v1";
const LOCAL_DIMS = 512;
const BATCH = 100;

const ai = features.ai ? new GoogleGenAI({ apiKey: env.GEMINI_API_KEY }) : null;

export const embeddingModel = () => (ai ? env.EMBEDDING_MODEL : LOCAL_MODEL);

const l2normalize = (v) => {
	const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
	return v.map((x) => x / norm);
};

const STOP = new Set("a an and are as at be by for from has have how i in is it of on or that the this to was what when which with you your".split(" "));

const tokenize = (text) =>
	(text.toLowerCase().match(/[a-z0-9+#]+/g) || []).filter((t) => t.length > 1 && !STOP.has(t));

const bucket = (term) => createHash("md5").update(term).digest().readUInt32LE(0) % LOCAL_DIMS;

export const localEmbed = (text) => {
	const v = new Array(LOCAL_DIMS).fill(0);
	const tokens = tokenize(text);
	tokens.forEach((t, i) => {
		v[bucket(t)] += 1;
		if (i > 0) v[bucket(`${tokens[i - 1]}_${t}`)] += 0.5;
	});
	return l2normalize(v);
};

/**
 * @param {string[]} texts
 * @param {"RETRIEVAL_DOCUMENT"|"RETRIEVAL_QUERY"} taskType
 * @returns {Promise<{ model: string, vectors: number[][] }>}
 */
export const embedTexts = async (texts, taskType = "RETRIEVAL_DOCUMENT") => {
	if (!texts.length) return { model: embeddingModel(), vectors: [] };
	if (!ai) return { model: LOCAL_MODEL, vectors: texts.map(localEmbed) };

	const vectors = [];
	for (let i = 0; i < texts.length; i += BATCH) {
		const res = await ai.models.embedContent({
			model: env.EMBEDDING_MODEL,
			contents: texts.slice(i, i + BATCH),
			config: { taskType, outputDimensionality: env.EMBEDDING_DIMENSIONS },
		});
		const batch = res.embeddings?.map((e) => e.values) || [];
		if (batch.length !== Math.min(BATCH, texts.length - i)) throw new Error("Embedding API returned an unexpected number of vectors");
		// Truncated (MRL) Gemini embeddings must be re-normalised for cosine similarity.
		vectors.push(...batch.map(l2normalize));
	}
	return { model: env.EMBEDDING_MODEL, vectors };
};

export const embedQuery = async (text) => {
	const { model, vectors } = await embedTexts([text], "RETRIEVAL_QUERY");
	return { model, vector: vectors[0] };
};

export const cosine = (a, b) => {
	let dot = 0;
	for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
	return dot; // both vectors are unit length
};
