/**
 * Restores a backup made by scripts/backup.js.
 *
 * Usage: npm run restore -- <backup folder> [--drop]
 *   --drop  empties each collection before restoring (otherwise existing _ids are skipped)
 *
 * Restoring overwrites production data when MONGO_URL points at production.
 * Test restores against a separate database first.
 */
import { createReadStream } from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";
import mongoose from "mongoose";
import { connectDB, disconnectDB } from "../config/db.js";

const { EJSON } = mongoose.mongo.BSON;
const dir = process.argv[2];
const drop = process.argv.includes("--drop");

const run = async () => {
	if (!dir || dir.startsWith("--")) throw new Error("Usage: npm run restore -- <backup folder> [--drop]");
	await connectDB();
	const db = mongoose.connection.db;
	const files = (await readdir(dir)).filter((f) => f.endsWith(".jsonl.gz"));

	for (const file of files) {
		const name = file.replace(/\.jsonl\.gz$/, "");
		const collection = db.collection(name);
		if (drop) await collection.deleteMany({});
		const rl = createInterface({ input: createReadStream(path.join(dir, file)).pipe(createGunzip()), crlfDelay: Infinity });

		let batch = [];
		let inserted = 0;
		const flush = async () => {
			if (!batch.length) return;
			try {
				const res = await collection.insertMany(batch, { ordered: false });
				inserted += res.insertedCount;
			} catch (err) {
				// Duplicate _ids (already present) are skipped; anything else is fatal.
				if (err?.code !== 11000 && !err?.writeErrors?.every((e) => e.code === 11000)) throw err;
				inserted += err.result?.insertedCount ?? 0;
			}
			batch = [];
		};
		for await (const line of rl) {
			if (!line.trim()) continue;
			batch.push(EJSON.parse(line, { relaxed: false }));
			if (batch.length >= 500) await flush();
		}
		await flush();
		console.log(`${name}: ${inserted} documents restored`);
	}
};

run()
	.catch((err) => {
		console.error("Restore failed:", err.message || err);
		process.exitCode = 1;
	})
	.finally(() => disconnectDB());
