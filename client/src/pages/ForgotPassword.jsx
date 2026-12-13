import { useState } from "react";
import { Link } from "react-router-dom";
import { sendPasswordResetEmail } from "firebase/auth";
import { FaKey } from "react-icons/fa";
import { auth } from "../firebase";
import AuthCard, { FormMessage } from "../components/AuthCard";
import { authErrorMessage } from "../utils/authErrors";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPassword() {
	const [email, setEmail] = useState("");
	const [status, setStatus] = useState("idle"); // idle | sending | sent
	const [error, setError] = useState("");

	const submit = async (e) => {
		e.preventDefault();
		setError("");
		if (!EMAIL.test(email.trim())) {
			setError("Please enter a valid email address.");
			return;
		}
		setStatus("sending");
		try {
			await sendPasswordResetEmail(auth, email.trim(), { url: `${window.location.origin}/login` });
			setStatus("sent");
		} catch (err) {
			// Don't reveal whether an account exists for this email.
			if (err?.code === "auth/user-not-found") {
				setStatus("sent");
				return;
			}
			setError(authErrorMessage(err));
			setStatus("idle");
		}
	};

	if (status === "sent") {
		return (
			<AuthCard icon={<FaKey size={20} />} title="Check your email" subtitle={`If an account exists for ${email.trim()}, we've sent a link to reset your password.`}>
				<div className="space-y-4 text-sm text-slate-600">
					<p>The link expires in 1 hour. Check your spam folder if you don't see it within a few minutes.</p>
					<Link to="/login" className="btn-primary w-full py-2.5 flex justify-center">
						Back to login
					</Link>
					<button type="button" onClick={() => setStatus("idle")} className="w-full text-primary font-medium hover:underline">
						Use a different email
					</button>
				</div>
			</AuthCard>
		);
	}

	return (
		<AuthCard icon={<FaKey size={20} />} title="Reset your password" subtitle="Enter your account email and we'll send you a reset link.">
			<form onSubmit={submit} className="space-y-4" noValidate>
				<div>
					<label htmlFor="reset-email" className="block text-sm font-medium text-slate-700 mb-1.5">
						Email address
					</label>
					<input
						id="reset-email"
						type="email"
						autoComplete="email"
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						placeholder="name@example.com"
						className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-4 focus:ring-primary/20 focus:border-primary"
					/>
				</div>
				<FormMessage>{error}</FormMessage>
				<button type="submit" disabled={status === "sending"} className="btn-primary w-full py-2.5 disabled:opacity-60">
					{status === "sending" ? "Sending..." : "Send reset link"}
				</button>
				<p className="text-center text-sm text-slate-500">
					Remembered it?{" "}
					<Link to="/login" className="text-primary font-medium hover:underline">
						Log in
					</Link>
				</p>
			</form>
		</AuthCard>
	);
}
