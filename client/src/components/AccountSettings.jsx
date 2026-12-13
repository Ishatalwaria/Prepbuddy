import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { FaDownload, FaExclamationTriangle, FaTrashAlt } from "react-icons/fa";
import api, { apiErrorMessage } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { FormMessage } from "./AuthCard";

/** "Download my data" and "Delete my account" for the profile page. */
export default function AccountSettings() {
	const { logout } = useAuth();
	const navigate = useNavigate();
	const [exporting, setExporting] = useState(false);
	const [showDelete, setShowDelete] = useState(false);
	const [confirmText, setConfirmText] = useState("");
	const [deleting, setDeleting] = useState(false);
	const [error, setError] = useState("");

	const downloadData = async () => {
		setExporting(true);
		setError("");
		try {
			const { data } = await api.get("/user/me/export");
			const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
			const url = URL.createObjectURL(blob);
			const a = Object.assign(document.createElement("a"), { href: url, download: "prepbuddy-my-data.json" });
			a.click();
			URL.revokeObjectURL(url);
		} catch (err) {
			setError(apiErrorMessage(err, "Could not export your data."));
		} finally {
			setExporting(false);
		}
	};

	const deleteAccount = async () => {
		setDeleting(true);
		setError("");
		try {
			await api.delete("/user/me", { data: { confirm: "DELETE" } });
			await logout();
			navigate("/", { replace: true, state: { accountDeleted: true } });
		} catch (err) {
			setError(apiErrorMessage(err, "Could not delete your account. Please try again."));
			setDeleting(false);
		}
	};

	const closeDialog = () => {
		if (deleting) return;
		setShowDelete(false);
		setConfirmText("");
	};

	return (
		<section className="bg-white rounded-3xl shadow-sm border border-slate-100 p-6 sm:p-8 mt-8" aria-labelledby="account-heading">
			<h2 id="account-heading" className="text-lg font-bold text-slate-900 mb-1">
				Your data
			</h2>
			<p className="text-sm text-slate-500 mb-5">Download a copy of everything PrepBuddy stores about you, or delete your account.</p>

			<FormMessage>{error}</FormMessage>

			<div className="flex flex-col sm:flex-row gap-3 mt-3">
				<button
					type="button"
					onClick={downloadData}
					disabled={exporting}
					className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
				>
					<FaDownload /> {exporting ? "Preparing..." : "Download my data"}
				</button>
				<button
					type="button"
					onClick={() => setShowDelete(true)}
					className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-red-200 text-red-600 hover:bg-red-50"
				>
					<FaTrashAlt /> Delete my account
				</button>
			</div>

			{showDelete && (
				<div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={closeDialog}>
					<div
						role="dialog"
						aria-modal="true"
						aria-labelledby="delete-title"
						className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6"
						onClick={(e) => e.stopPropagation()}
					>
						<div className="w-12 h-12 rounded-xl bg-red-50 text-red-500 flex items-center justify-center mb-4">
							<FaExclamationTriangle size={20} />
						</div>
						<h3 id="delete-title" className="text-lg font-bold text-slate-900">
							Delete your account permanently?
						</h3>
						<p className="text-sm text-slate-600 mt-2">
							This deletes your profile, all interviews, reports, your stored resume and your login. <strong>This cannot be undone.</strong>{" "}
							Consider downloading your data first.
						</p>
						<label htmlFor="confirm-delete" className="block text-sm font-medium text-slate-700 mt-4 mb-1.5">
							Type <span className="font-mono font-bold">DELETE</span> to confirm
						</label>
						<input
							id="confirm-delete"
							value={confirmText}
							onChange={(e) => setConfirmText(e.target.value)}
							autoComplete="off"
							className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-4 focus:ring-red-100 focus:border-red-400"
						/>
						<div className="flex flex-col-reverse sm:flex-row gap-3 mt-5 sm:justify-end">
							<button type="button" onClick={closeDialog} disabled={deleting} className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50">
								Cancel
							</button>
							<button
								type="button"
								onClick={deleteAccount}
								disabled={confirmText !== "DELETE" || deleting}
								className="px-5 py-2.5 rounded-xl bg-red-600 text-white font-medium hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
							>
								{deleting ? "Deleting..." : "Delete account"}
							</button>
						</div>
					</div>
				</div>
			)}
		</section>
	);
}
