/**
 * Full logical backup of the database to ./backups/<timestamp>/<collection>.jsonl.gz
 * (Extended JSON, so ObjectIds and dates round-trip exactly).
 *
 * Usage: npm run backup                 (uses MONGO_URL from .env)
 *        npm run backup -- --out D:/safe/place
 * Restore with: npm run restore -- <backup folder>
 *
 * Backups contain personal data: store them encrypted (e.g. a private, encrypted
 * drive) and delete old ones. MongoDB Atlas M0 (free) has no automatic backups,
 * so run this on a schedule, or upgrade to a paid tier with continuous backups.
 */
import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { createGzip } from "node:zlib";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import mongoose from "mongoose";
import { connectDB, disconnectDB } from "../config/db.js";

const { EJSON } = mongoose.mongo.BSON;

const argOut = process.argv.indexOf("--out");
const baseDir = argOut > -1 ? process.argv[argOut + 1] : path.resolve("backups");

const run = async () => {
	await connectDB();
	const db = mongoose.connection.db;
	const stamp = new Date().toISOString().replace(/[:.]/g, "-");
	const dir = path.join(baseDir, `prepbuddy-${stamp}`);
	await mkdir(dir, { recursive: true });

	const collections = (await db.listCollections({}, { nameOnly: true }).toArray())
		.map((c) => c.name)
		.filter((n) => !n.startsWith("system."));

	let total = 0;
	for (const name of collections) {
		let count = 0;
		const cursor = db.collection(name).find({});
		const lines = Readable.from(
			(async function* () {
				for await (const doc of cursor) {
					count++;
					yield EJSON.stringify(doc, { relaxed: false }) + "\n";
				}
			})()
		);
		await pipeline(lines, createGzip(), createWriteStream(path.join(dir, `${name}.jsonl.gz`)));
		console.log(`${name}: ${count} documents`);
		total += count;
	}
	console.log(`\nBackup complete: ${total} documents in ${collections.length} collections\n-> ${dir}`);
};

run()
	.catch((err) => {
		console.error("Backup failed:", err);
		process.exitCode = 1;
	})
	.finally(() => disconnectDB());
