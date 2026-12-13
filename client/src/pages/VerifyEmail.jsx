import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { sendEmailVerification } from "firebase/auth";
import { FaEnvelopeOpenText } from "react-icons/fa";
import AuthCard, { FormMessage } from "../components/AuthCard";
import { useAuth } from "../context/AuthContext";
import { authErrorMessage, needsEmailVerification } from "../utils/authErrors";

const RESEND_COOLDOWN = 60;

export default function VerifyEmail() {
	const { user, refreshUser, refreshProfile, logout } = useAuth();
	const navigate = useNavigate();
	const [cooldown, setCooldown] = useState(0);
	const [checking, setChecking] = useState(false);
	const [message, setMessage] = useState({ type: "success", text: "" });

	// Already verified (or a Google/GitHub account): nothing to do here.
	useEffect(() => {
		if (user && !needsEmailVerification(user)) navigate("/dashboard", { replace: true });
	}, [user, navigate]);

	useEffect(() => {
		if (cooldown <= 0) return;
		const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
		return () => clearTimeout(t);
	}, [cooldown]);

	// Notice verification done in another tab when the user comes back to this one.
	useEffect(() => {
		const onFocus = () => refreshUser().catch(() => {});
		window.addEventListener("focus", onFocus);
		return () => window.removeEventListener("focus", onFocus);
	}, [refreshUser]);

	const resend = async () => {
		setMessage({ type: "success", text: "" });
		try {
			await sendEmailVerification(user, { url: `${window.location.origin}/onboarding` });
			setCooldown(RESEND_COOLDOWN);
			setMessage({ type: "success", text: "Verification email sent. Check your inbox and spam folder." });
		} catch (err) {
			setMessage({ type: "error", text: authErrorMessage(err) });
		}
	};

	const checkVerified = async () => {
		setChecking(true);
		setMessage({ type: "success", text: "" });
		try {
			const fresh = await refreshUser();
			if (fresh?.emailVerified) {
				await refreshProfile();
				navigate("/onboarding", { replace: true });
			} else {
				setMessage({ type: "error", text: "Your email isn't verified yet. Click the link in the email, then try again." });
			}
		} catch (err) {
			setMessage({ type: "error", text: authErrorMessage(err) });
		} finally {
			setChecking(false);
		}
	};

	return (
		<AuthCard
			icon={<FaEnvelopeOpenText size={20} />}
			title="Verify your email"
			subtitle={`We sent a verification link to ${user?.email || "your email"}. Click it to activate your account.`}
		>
			<div className="space-y-4">
				<FormMessage type={message.type}>{message.text}</FormMessage>
				<button onClick={checkVerified} disabled={checking} className="btn-primary w-full py-2.5 disabled:opacity-60">
					{checking ? "Checking..." : "I've verified my email"}
				</button>
				<button
					onClick={resend}
					disabled={cooldown > 0}
					className="w-full py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed"
				>
					{cooldown > 0 ? `Resend email in ${cooldown}s` : "Resend verification email"}
				</button>
				<p className="text-center text-sm text-slate-500">
					Wrong email?{" "}
					<button onClick={logout} className="text-primary font-medium hover:underline">
						Log out and sign up again
					</button>
				</p>
			</div>
		</AuthCard>
	);
}
