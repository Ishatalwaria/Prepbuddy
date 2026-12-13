import { defineConfig, devices } from "@playwright/test";

// Public placeholder config: these tests never talk to a real Firebase project or API.
const env = {
	VITE_API_URL: "http://127.0.0.1:5999",
	VITE_FIREBASE_API_KEY: "e2e-placeholder-api-key",
	VITE_FIREBASE_AUTH_DOMAIN: "e2e-placeholder.firebaseapp.com",
	VITE_FIREBASE_PROJECT_ID: "e2e-placeholder",
	VITE_FIREBASE_STORAGE_BUCKET: "e2e-placeholder.appspot.com",
	VITE_FIREBASE_MESSAGING_SENDER_ID: "000000000000",
	VITE_FIREBASE_APP_ID: "1:000000000000:web:0000000000000000",
};

// Locally, PW_CHANNEL=msedge (or chrome) uses an installed browser instead of downloading one.
const channel = process.env.PW_CHANNEL || undefined;

export default defineConfig({
	testDir: "e2e",
	// Signed-in flow tests need the API server: see playwright.flow.config.js.
	testIgnore: "**/*.flow.spec.js",
	fullyParallel: true,
	// GitHub's runners have 2 cores; more workers than that makes page loads slow enough
	// to time out. Locally Playwright picks the worker count itself.
	workers: process.env.CI ? 2 : undefined,
	// Lazy-loaded pages on a busy CI machine can take a few seconds.
	expect: { timeout: 10_000 },
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? "github" : "list",
	use: { baseURL: "http://127.0.0.1:4173", trace: "retain-on-failure" },
	projects: [
		{ name: "desktop", use: { ...devices["Desktop Chrome"], channel } },
		{ name: "mobile", use: { ...devices["Pixel 7"], channel } },
	],
	webServer: {
		command: "npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort",
		url: "http://127.0.0.1:4173",
		env,
		timeout: 180_000,
		reuseExistingServer: !process.env.CI,
	},
});
