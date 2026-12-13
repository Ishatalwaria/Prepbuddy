import { describe, expect, it } from "vitest";
import request from "supertest";
import { auth, makeApp, setupInterview } from "./helpers.js";
import { chunkText } from "../services/rag/chunker.js";
import { cosine, localEmbed } from "../services/rag/embeddings.js";
import { ensureKnowledgeBase, indexResume, ingestKnowledgeBase, retrieve } from "../services/rag/index.js";
import KnowledgeChunk from "../models/KnowledgeChunk.js";
import Report from "../models/ReportModel.js";
import { drainQueue } from "../services/queue/index.js";
import User from "../models/UserModel.js";

describe("chunker", () => {
	it("splits markdown into sized, overlapping chunks with heading context", () => {
		const para = "Indexes speed up reads. ".repeat(60);
		const chunks = chunkText(`# Databases\n\n## Indexing\n\n${para}\n\n## Transactions\n\nACID means atomic.`, {
			size: 300,
			overlap: 60,
			title: "DBMS",
		});
		expect(chunks.length).toBeGreaterThan(3);
		for (const c of chunks) expect(c.text.length).toBeLessThanOrEqual(300 + 60);
		expect(chunks[0].section).toBe("DBMS > Databases > Indexing");
		expect(chunks.at(-1)).toEqual({ section: "DBMS > Databases > Transactions", text: "ACID means atomic." });
		// Overlap: the start of chunk 2 repeats the end of chunk 1.
		expect(chunks[0].text.endsWith(chunks[1].text.slice(0, 20))).toBe(false);
		expect(chunks[0].text).toContain(chunks[1].text.split(" ").slice(0, 3).join(" "));
	});

	it("handles empty input and rejects bad options", () => {
		expect(chunkText("")).toEqual([]);
		expect(() => chunkText("x", { size: 100, overlap: 100 })).toThrow();
	});
});

describe("embeddings (offline)", () => {
	it("are unit length and rank related text higher", () => {
		const q = localEmbed("database index b-tree query speed");
		const related = localEmbed("A database index such as a B-tree speeds up query lookups");
		const unrelated = localEmbed("Describe a conflict with a teammate using the STAR method");
		expect(Math.abs(cosine(q, q) - 1)).toBeLessThan(1e-9);
		expect(cosine(q, related)).toBeGreaterThan(cosine(q, unrelated));
	});
});

describe("retrieval", () => {
	it("ingests the knowledge base idempotently and retrieves relevant notes", async () => {
		const first = await ingestKnowledgeBase();
		expect(first.files).toBeGreaterThan(5);
		expect(first.embedded).toBe(first.files);
		const second = await ingestKnowledgeBase();
		expect(second.unchanged).toBe(first.files);

		const hits = await retrieve("What are ACID properties of database transactions and isolation levels?");
		expect(hits.length).toBeGreaterThan(0);
		expect(hits[0].title).toMatch(/Database/i);
	});

	it("never returns another user's resume chunks", async () => {
		const [a, b] = await User.create([
			{ firebase_user_id: "ra", name: "A" },
			{ firebase_user_id: "rb", name: "B" },
		]);
		await indexResume(a._id, "Kubernetes operator written in Rust for the zebra-ledger project.");
		await indexResume(b._id, "Android app in Kotlin for a bakery.");

		const forA = await retrieve("zebra-ledger Kubernetes Rust operator", { userId: a._id, sourceTypes: ["resume"] });
		expect(forA.some((c) => c.text.includes("zebra-ledger"))).toBe(true);

		const forB = await retrieve("zebra-ledger Kubernetes Rust operator", { userId: b._id, sourceTypes: ["resume"] });
		expect(forB.some((c) => c.text.includes("zebra-ledger"))).toBe(false);

		const anonymous = await retrieve("zebra-ledger Kubernetes Rust operator", { sourceTypes: ["resume"] });
		expect(anonymous).toEqual([]);
	});

	it("re-indexing a resume replaces the old chunks", async () => {
		const u = await User.create({ firebase_user_id: "rc", name: "C" });
		await indexResume(u._id, "Old resume text about COBOL.");
		await indexResume(u._id, "New resume text about TypeScript.");
		const chunks = await KnowledgeChunk.find({ owner_key: String(u._id) }).lean();
		expect(chunks).toHaveLength(1);
		expect(chunks[0].text).toContain("TypeScript");
	});

	it("attaches knowledge-base references to evaluated answers", async () => {
		await ensureKnowledgeBase();
		const app = makeApp();
		const id = (await setupInterview(app, "rd", { role: "Backend Developer" })).body.interview._id;
		await request(app)
			.post(`/api/interview/${id}/answer`)
			.set(auth("rd"))
			.send({ questionId: 0, answer: "I would add database indexes and caching to cut query latency." });
		await drainQueue();
		const user = await User.findOne({ firebase_user_id: "rd" });
		const report = await Report.findOne({ interviewId: id, userId: user._id }).lean();
		expect(Array.isArray(report.answers[0].references)).toBe(true);
	});
});
