/**
 * Fails the build if a server-only secret leaked into the browser bundle.
 *
 * Everything in client/dist is public. Only the Firebase web config (designed to be
 * public), the API URL and the Sentry DSN may appear there. Run after `vite build`.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const DIST = path.resolve(process.argv[2] || "dist");

const FORBIDDEN = [
	[/-----BEGIN (RSA |EC )?PRIVATE KEY-----/, "a private key"],
	[/"private_key"\s*:/, "a service-account private key"],
	[/mongodb(\+srv)?:\/\/[^\s"'`]+:[^\s"'`]+@/, "a MongoDB connection string with a password"],
	[/\bapi_secret\b\s*[:=]\s*["'`][A-Za-z0-9_-]{10,}/, "a Cloudinary API secret"],
	[/cloudinary:\/\/\d+:[A-Za-z0-9_-]+@/, "a Cloudinary URL with credentials"],
	[/\bsk-(ant|proj|live)?-?[A-Za-z0-9_-]{20,}/, "an API secret key (sk-...)"],
	[/\bhf_[A-Za-z0-9]{30,}/, "a Hugging Face token"],
	[/\b(GEMINI_API_KEY|SMTP_PASS|CLOUDINARY_API_SECRET|FIREBASE_SERVICE_ACCOUNT\w*|MONGO_URL)\b/, "a server-only variable name"],
];

const walk = async (dir) => {
	const entries = await readdir(dir, { withFileTypes: true });
	const nested = await Promise.all(entries.map((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)])));
	return nested.flat();
};

const files = (await walk(DIST)).filter((f) => /\.(js|html|css|json|map|txt)$/.test(f));
const problems = [];
for (const file of files) {
	const text = await readFile(file, "utf8");
	for (const [pattern, what] of FORBIDDEN) {
		if (pattern.test(text)) problems.push(`${path.relative(DIST, file)} contains ${what}`);
	}
}

if (problems.length) {
	console.error("Secret leak check FAILED. These must never ship to the browser:\n  " + problems.join("\n  "));
	process.exit(1);
}
console.log(`Secret leak check passed (${files.length} files scanned).`);
