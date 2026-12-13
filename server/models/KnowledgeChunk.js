import mongoose from "mongoose";
import { ownerScoped } from "./plugins/ownerScoped.js";

/**
 * A chunk of text plus its embedding: the vector store for RAG.
 *   owner_key = "global"   -> shared knowledge base (interview prep notes)
 *   owner_key = <user id>  -> private to that user (their resume)
 * A string key (not ObjectId/null) keeps Atlas Vector Search pre-filters simple.
 * Owner scoping applies: every query must say whose chunks it may see.
 */
const knowledgeChunkSchema = new mongoose.Schema({
	owner_key: { type: String, required: true },
	source_type: { type: String, enum: ["kb", "resume"], required: true },
	source_id: { type: String, required: true }, // kb file name, or "resume"
	title: { type: String, required: true },
	section: { type: String, default: "" },
	text: { type: String, required: true },
	content_hash: { type: String, required: true },
	// Hash of the whole source file, so unchanged KB files are not re-embedded.
	file_hash: { type: String, default: null },
	embedding: { type: [Number], required: true },
	embedding_model: { type: String, required: true },
	created_at: { type: Date, default: Date.now },
});

knowledgeChunkSchema.index({ owner_key: 1, source_type: 1, embedding_model: 1 });
knowledgeChunkSchema.index({ source_type: 1, source_id: 1 });
knowledgeChunkSchema.plugin(ownerScoped, { field: "owner_key" });

export const GLOBAL_OWNER = "global";

const KnowledgeChunk = mongoose.model("KnowledgeChunk", knowledgeChunkSchema, "knowledge_chunks");
export default KnowledgeChunk;
