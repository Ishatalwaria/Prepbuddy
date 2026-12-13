import { defineConfig, devices } from "@playwright/test";

/**
 * Signed-in browser tests of the core flow: sign in, onboarding, interview setup,
 * answering, background grading and the report. Runs against a real API server with
 * an in-memory database, stub auth and the offline AI (server/scripts/e2e-server.js).
 *
 *   npm run e2e:flow
 */
const API_PORT = 5999;
const WEB_PORT = 4174;

const clientEnv = {
	VITE_API_URL: `http://127.0.0.1:${API_PORT}`,
	VITE_FIREBASE_API_KEY: "e2e-placeholder-api-key",
	VITE_FIREBASE_AUTH_DOMAIN: "e2e-placeholder.firebaseapp.com",
	VITE_FIREBASE_PROJECT_ID: "e2e-placeholder",
	VITE_FIREBASE_STORAGE_BUCKET: "e2e-placeholder.appspot.com",
	VITE_FIREBASE_MESSAGING_SENDER_ID: "000000000000",
	VITE_FIREBASE_APP_ID: "1:000000000000:web:0000000000000000",
};

const channel = process.env.PW_CHANNEL || undefined;

export default defineConfig({
	testDir: "e2e",
	testMatch: "**/*.flow.spec.js",
	timeout: 90_000,
	expect: { timeout: 15_000 },
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? "github" : "list",
	use: {
		baseURL: `http://127.0.0.1:${WEB_PORT}`,
		trace: "retain-on-failure",
		// The interview page asks for the camera and microphone: grant them with fake devices.
		permissions: ["camera", "microphone"],
		launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] },
	},
	projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"], channel } }],
	webServer: [
		{
			command: "node scripts/e2e-server.js",
			cwd: "../server",
			url: `http://127.0.0.1:${API_PORT}/api/health`,
			env: { PORT: String(API_PORT), CLIENT_ORIGINS: `http://127.0.0.1:${WEB_PORT}` },
			timeout: 120_000,
			reuseExistingServer: false,
		},
		{
			command: `npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --host 127.0.0.1 --port ${WEB_PORT} --strictPort`,
			url: `http://127.0.0.1:${WEB_PORT}`,
			env: clientEnv,
			timeout: 180_000,
			reuseExistingServer: false,
		},
	],
});
