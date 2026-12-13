import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import env from "../../config/env.js";
import KnowledgeChunk, { GLOBAL_OWNER } from "../../models/KnowledgeChunk.js";
import { chunkText } from "./chunker.js";
import { cosine, embedQuery, embedTexts, embeddingModel } from "./embeddings.js";

/**
 * Retrieval-augmented generation (RAG).
 *
 *   ingest:   markdown notes / resume text -> chunks -> embeddings -> knowledge_chunks
 *   retrieve: query -> embedding -> nearest chunks the user may see (KB + own resume)
 *
 * Retrieved chunks are injected into the Gemini prompts so questions and feedback
 * are grounded in curated material instead of the model's memory alone.
 *
 * Vector search: MongoDB Atlas Vector Search when VECTOR_SEARCH_INDEX is set,
 * otherwise exact cosine similarity in-process (fine for a few thousand chunks,
 * and the only option on local/in-memory MongoDB).
 */

const KB_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../knowledge");
const MAX_SCAN = 5000;

const sha = (s) => createHash("sha256").update(s).digest("hex");
const ownerKeysFor = (userId) => (userId ? [GLOBAL_OWNER, String(userId)] : [GLOBAL_OWNER]);

let vectorSearchFailed = false;

const atlasSearch = async (vector, filter, k) =>
	KnowledgeChunk.aggregate([
		{
			$vectorSearch: {
				index: env.VECTOR_SEARCH_INDEX,
				path: "embedding",
				queryVector: vector,
				numCandidates: Math.max(50, k * 15),
				limit: k,
				filter,
			},
		},
		{ $project: { title: 1, section: 1, text: 1, source_type: 1, score: { $meta: "vectorSearchScore" } } },
	]);

const localSearch = async (vector, filter, k) => {
	const candidates = await KnowledgeChunk.find(filter)
		.select("title section text source_type embedding")
		.limit(MAX_SCAN)
		.lean();
	return candidates
		.map(({ embedding, ...rest }) => ({ ...rest, score: cosine(vector, embedding) }))
		.sort((a, b) => b.score - a.score)
		.slice(0, k);
};

/**
 * Returns the k most relevant chunks for `query` that `userId` is allowed to see.
 * Never throws: retrieval failure degrades to "no context".
 */
export const retrieve = async (query, { userId, k = 4, sourceTypes = ["kb", "resume"], minScore = 0.05 } = {}) => {
	if (!env.RAG_ENABLED || !query?.trim()) return [];
	try {
		const { model, vector } = await embedQuery(query.slice(0, 2000));
		const filter = {
			owner_key: { $in: ownerKeysFor(userId) },
			embedding_model: model,
			source_type: { $in: sourceTypes },
		};
		let results;
		if (env.VECTOR_SEARCH_INDEX && !vectorSearchFailed) {
			try {
				results = await atlasSearch(vector, filter, k);
			} catch (err) {
				vectorSearchFailed = true;
				console.warn("Atlas Vector Search unavailable, using in-process search:", err?.message || err);
			}
		}
		results ??= await localSearch(vector, filter, k);
		return results.filter((r) => r.score >= minScore);
	} catch (err) {
		console.error("RAG retrieval failed:", err?.message || err);
		return [];
	}
};

/** Formats retrieved chunks for a prompt. */
export const formatContext = (chunks) =>
	chunks.map((c, i) => `[${i + 1}] ${c.section || c.title}\n${c.text}`).join("\n\n");

/** Unique, human-readable source names for display. */
export const sourceTitles = (chunks) => [...new Set(chunks.filter((c) => c.source_type === "kb").map((c) => c.section || c.title))];

const storeChunks = async ({ ownerKey, sourceType, sourceId, title, chunks, fileHash = null }) => {
	if (!chunks.length) return 0;
	const { model, vectors } = await embedTexts(chunks.map((c) => `${c.section}\n${c.text}`));
	await KnowledgeChunk.insertMany(
		chunks.map((c, i) => ({
			owner_key: ownerKey,
			source_type: sourceType,
			source_id: sourceId,
			title,
			section: c.section,
			text: c.text,
			content_hash: sha(c.text),
			embedding: vectors[i],
			embedding_model: model,
			file_hash: fileHash,
		}))
	);
	return chunks.length;
};

/** Replaces a user's indexed resume. Only that user can ever retrieve these chunks. */
export const indexResume = async (userId, resumeText) => {
	if (!env.RAG_ENABLED) return 0;
	const ownerKey = String(userId);
	await KnowledgeChunk.deleteMany({ owner_key: ownerKey, source_type: "resume" });
	const chunks = chunkText(resumeText, { size: 700, overlap: 100, title: "Your resume" });
	return storeChunks({ ownerKey, sourceType: "resume", sourceId: "resume", title: "Your resume", chunks });
};

export const deleteUserChunks = (userId) => KnowledgeChunk.deleteMany({ owner_key: String(userId) });

/**
 * Indexes server/knowledge/*.md. Idempotent: a file is re-embedded only when its
 * content or the embedding model changes. Returns per-file stats.
 */
export const ingestKnowledgeBase = async ({ log = () => {} } = {}) => {
	const model = embeddingModel();
	const files = (await readdir(KB_DIR)).filter((f) => f.endsWith(".md")).sort();
	const stats = { files: files.length, embedded: 0, unchanged: 0, removed: 0 };

	for (const file of files) {
		const raw = await readFile(path.join(KB_DIR, file), "utf8");
		const title = /^#\s+(.+)$/m.exec(raw)?.[1]?.trim() || file.replace(/\.md$/, "");
		const fileHash = sha(raw);
		const scope = { owner_key: GLOBAL_OWNER, source_type: "kb", source_id: file };

		if (await KnowledgeChunk.exists({ ...scope, embedding_model: model, file_hash: fileHash })) {
			stats.unchanged++;
			continue;
		}
		await KnowledgeChunk.deleteMany(scope);
		const chunks = chunkText(raw.replace(/^#\s+.+$/m, ""), { title });
		await storeChunks({ ownerKey: GLOBAL_OWNER, sourceType: "kb", sourceId: file, title, chunks, fileHash });
		stats.embedded++;
		log(`embedded ${file}: ${chunks.length} chunks`);
	}

	const removed = await KnowledgeChunk.deleteMany({ owner_key: GLOBAL_OWNER, source_type: "kb", source_id: { $nin: files } });
	stats.removed = removed.deletedCount;
	return stats;
};

/** Indexes the knowledge base in the background if it is empty for the current model. */
export const ensureKnowledgeBase = async () => {
	if (!env.RAG_ENABLED) return;
	const has = await KnowledgeChunk.exists({ owner_key: GLOBAL_OWNER, source_type: "kb", embedding_model: embeddingModel() });
	if (has) return;
	const stats = await ingestKnowledgeBase({ log: (m) => console.log(`[rag] ${m}`) });
	console.log(`[rag] knowledge base ready: ${JSON.stringify(stats)}`);
};

/** Atlas Vector Search index definition (also printed by `npm run kb:ingest`). */
export const vectorIndexDefinition = () => ({
	name: env.VECTOR_SEARCH_INDEX || "knowledge_vector_index",
	type: "vectorSearch",
	definition: {
		fields: [
			{ type: "vector", path: "embedding", numDimensions: env.EMBEDDING_DIMENSIONS, similarity: "cosine" },
			{ type: "filter", path: "owner_key" },
			{ type: "filter", path: "embedding_model" },
			{ type: "filter", path: "source_type" },
		],
	},
});
