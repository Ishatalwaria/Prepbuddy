import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		environment: "node",
		setupFiles: ["./tests/setup.js"],
		// Tests never use real credentials, even if a local .env exists
		// (dotenv does not override variables that are already set).
		env: {
			NODE_ENV: "test",
			MONGO_URL: "",
			GEMINI_API_KEY: "",
			CLOUDINARY_CLOUD_NAME: "",
			CLOUDINARY_API_KEY: "",
			CLOUDINARY_API_SECRET: "",
			SMTP_USER: "",
			SMTP_PASS: "",
			SMTP_HOST: "",
			FIREBASE_SERVICE_ACCOUNT_BASE64: "",
			FIREBASE_SERVICE_ACCOUNT: "",
			CLIENT_ORIGINS: "http://localhost:5173,https://prepbuddy.example",
			RATE_LIMIT_CONTACT_PER_HOUR: "3",
		},
		fileParallelism: false,
		testTimeout: 20000,
		hookTimeout: 180000,
	},
});
