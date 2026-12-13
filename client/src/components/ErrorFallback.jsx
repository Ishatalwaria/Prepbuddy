import { Link, isRouteErrorResponse, useRouteError } from "react-router-dom";
import { useEffect } from "react";
import { FaExclamationTriangle } from "react-icons/fa";
import { reportError } from "../lib/monitoring";

/** Friendly screen for crashes, used by the error boundary and as the router's errorElement. */
export function ErrorScreen({ title = "Something went wrong", message, onRetry }) {
	return (
		<div className="min-h-[70vh] flex items-center justify-center px-4">
			<div className="max-w-md w-full text-center bg-white rounded-2xl border border-slate-100 shadow-sm p-8">
				<div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-red-50 text-red-500 flex items-center justify-center text-2xl">
					<FaExclamationTriangle />
				</div>
				<h1 className="text-xl font-bold text-slate-900 mb-2">{title}</h1>
				<p className="text-slate-500 mb-6">
					{message || "An unexpected error occurred. It has been reported, and reloading usually fixes it."}
				</p>
				<div className="flex flex-col sm:flex-row gap-3 justify-center">
					<button onClick={onRetry || (() => window.location.reload())} className="btn-primary px-6 py-2.5">
						Try again
					</button>
					<Link to="/" reloadDocument className="px-6 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50">
						Go home
					</Link>
				</div>
			</div>
		</div>
	);
}

/** Router errorElement: catches render errors and failed lazy-loaded pages. */
export function RouteError() {
	const error = useRouteError();
	useEffect(() => {
		if (!isRouteErrorResponse(error)) reportError(error, { source: "route" });
	}, [error]);

	// A new deploy replaces chunk files; an old tab then fails to load a page. Reloading fixes it.
	const isChunkError = /Failed to fetch dynamically imported module|Importing a module script failed/i.test(error?.message || "");
	if (isChunkError) {
		return <ErrorScreen title="A new version is available" message="PrepBuddy was just updated. Reload to get the latest version." />;
	}
	if (isRouteErrorResponse(error) && error.status === 404) {
		return <ErrorScreen title="Page not found" message="This page doesn't exist." />;
	}
	return <ErrorScreen />;
}
