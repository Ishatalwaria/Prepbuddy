import ReactDOM from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";
import router from "./routes";
import "./styles/index.css";
import { AuthProvider } from "./context/AuthContext";
import { initMonitoring, Sentry } from "./lib/monitoring";
import { ErrorScreen } from "./components/ErrorFallback";

initMonitoring();

/**
 * Strip ids from page URLs before they reach analytics, so analytics sees
 * "/interview/[id]" rather than individual interview ids.
 */
const scrubAnalytics = (event) => ({
	...event,
	url: event.url.replace(/\/[a-f0-9]{24}(?=\/|$|\?)/gi, "/[id]"),
});

ReactDOM.createRoot(document.getElementById("root")).render(
	<Sentry.ErrorBoundary fallback={({ resetError }) => <ErrorScreen onRetry={resetError} />}>
		<AuthProvider>
			<RouterProvider router={router} />
		</AuthProvider>
		{/* Cookieless, privacy-friendly page analytics. Active only when deployed on Vercel. */}
		<Analytics beforeSend={scrubAnalytics} />
	</Sentry.ErrorBoundary>
);
