/**
 * Indexes server/knowledge/*.md into the RAG vector store, and (when
 * VECTOR_SEARCH_INDEX is set) creates the Atlas Vector Search index.
 *
 * Usage: npm run kb:ingest
 * Re-run after editing the knowledge files; unchanged files are skipped.
 * The server also runs this automatically on first boot.
 */
import mongoose from "mongoose";
import env from "../config/env.js";
import { connectDB, disconnectDB } from "../config/db.js";
import { ingestKnowledgeBase, vectorIndexDefinition } from "../services/rag/index.js";
import { embeddingModel } from "../services/rag/embeddings.js";

const run = async () => {
	await connectDB();
	console.log(`Embedding model: ${embeddingModel()}`);
	const stats = await ingestKnowledgeBase({ log: console.log });
	console.log("Knowledge base:", stats);

	const def = vectorIndexDefinition();
	if (!env.VECTOR_SEARCH_INDEX) {
		console.log("\nVECTOR_SEARCH_INDEX is not set: retrieval uses in-process cosine search.");
		console.log("To use Atlas Vector Search, set VECTOR_SEARCH_INDEX=knowledge_vector_index and re-run.");
		return;
	}
	try {
		const collection = mongoose.connection.db.collection("knowledge_chunks");
		const existing = await collection.listSearchIndexes(def.name).toArray();
		if (existing.length) {
			console.log(`Atlas Vector Search index "${def.name}" already exists (status: ${existing[0].status}).`);
		} else {
			await collection.createSearchIndex(def);
			console.log(`Created Atlas Vector Search index "${def.name}". It takes a minute to become queryable.`);
		}
	} catch (err) {
		console.error(`Could not create the vector index automatically (${err.message}).`);
		console.error("Create it in Atlas > Atlas Search > Create Index > JSON editor, on collection knowledge_chunks:");
		console.error(JSON.stringify(def, null, 2));
	}
};

run()
	.catch((err) => {
		console.error("Ingest failed:", err);
		process.exitCode = 1;
	})
	.finally(() => disconnectDB());
