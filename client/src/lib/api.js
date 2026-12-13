import axios from "axios";
import { auth } from "../firebase";

const baseURL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

if (!baseURL) {
	console.error("VITE_API_URL is not set. API calls will fail.");
}

/**
 * The one HTTP client for the backend. It attaches the current user's Firebase
 * ID token to every request (getIdToken refreshes it when it is about to expire),
 * so pages never handle tokens themselves.
 */
const api = axios.create({
	baseURL: `${baseURL}/api`,
	timeout: 120000, // interview setup and answer scoring call the AI
});

api.interceptors.request.use(async (config) => {
	const user = auth.currentUser;
	if (user) {
		const token = await user.getIdToken();
		config.headers.Authorization = `Bearer ${token}`;
	}
	return config;
});

/** Human-readable message for an API error. */
export const apiErrorMessage = (err, fallback = "Something went wrong") => {
	if (err?.code === "ECONNABORTED") return "The request timed out. Please try again.";
	if (!err?.response) return "Cannot reach the server. Check your connection.";
	if (err.response.status === 429) return err.response.data?.error || "Too many requests. Please wait a moment.";
	return err.response.data?.error || fallback;
};

export default api;
