import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { FaArrowLeft, FaArrowRight, FaBullseye, FaCheckCircle, FaMicrophone, FaRocket, FaVideo } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import api, { apiErrorMessage } from "../lib/api";
import { FormMessage } from "../components/AuthCard";

const LEVELS = [
	{ value: "fresher", label: "Fresher", hint: "Student or 0 years" },
	{ value: "junior", label: "Junior", hint: "1–2 years" },
	{ value: "mid", label: "Mid", hint: "3–5 years" },
	{ value: "senior", label: "Senior", hint: "5+ years" },
];
const ROLE_SUGGESTIONS = ["Software Engineer", "Frontend Developer", "Backend Developer", "Full Stack Developer", "Data Analyst", "ML Engineer"];
const STEPS = ["Your goal", "How it works", "Ready"];

export default function Onboarding() {
	const { user, profile, setProfile } = useAuth();
	const navigate = useNavigate();
	const [step, setStep] = useState(0);
	const [role, setRole] = useState(profile?.target_role || "");
	const [level, setLevel] = useState(profile?.experience_level || "fresher");
	const [roleError, setRoleError] = useState("");
	const [deviceCheck, setDeviceCheck] = useState("idle"); // idle | checking | ok | denied
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");

	const firstName = (profile?.name || user?.displayName || "").split(" ")[0];

	const next = () => {
		if (step === 0 && role.trim().length < 2) {
			setRoleError("Tell us which role you're preparing for.");
			return;
		}
		setRoleError("");
		setStep((s) => s + 1);
	};

	const checkDevices = async () => {
		setDeviceCheck("checking");
		try {
			const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
			stream.getTracks().forEach((t) => t.stop());
			setDeviceCheck("ok");
		} catch {
			setDeviceCheck("denied");
		}
	};

	const finish = async (destination) => {
		setSaving(true);
		setError("");
		try {
			const { data } = await api.put("/user/me/onboarding", { target_role: role.trim(), experience_level: level });
			setProfile(data);
			navigate(destination, { replace: true });
		} catch (err) {
			setError(apiErrorMessage(err, "Could not save your preferences. Please try again."));
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="min-h-[calc(100vh-4rem)] bg-slate-50 flex items-center justify-center px-4 py-10">
			<div className="w-full max-w-xl">
				{/* Progress */}
				<ol className="flex items-center justify-between mb-8" aria-label="Onboarding progress">
					{STEPS.map((label, i) => (
						<li key={label} className="flex-1 flex flex-col items-center text-xs sm:text-sm">
							<span
								className={`w-8 h-8 rounded-full flex items-center justify-center font-semibold mb-1 ${
									i < step ? "bg-green-500 text-white" : i === step ? "bg-primary text-white" : "bg-slate-200 text-slate-500"
								}`}
								aria-current={i === step ? "step" : undefined}
							>
								{i < step ? <FaCheckCircle /> : i + 1}
							</span>
							<span className={i === step ? "text-slate-900 font-medium" : "text-slate-400"}>{label}</span>
						</li>
					))}
				</ol>

				<div className="bg-white rounded-3xl shadow-xl border border-slate-100 p-6 sm:p-8">
					{step === 0 && (
						<section>
							<div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4">
								<FaBullseye size={20} />
							</div>
							<h1 className="text-2xl font-bold text-slate-900">Welcome{firstName ? `, ${firstName}` : ""}! 👋</h1>
							<p className="text-slate-500 mt-2 mb-6">Tell us what you're preparing for and we'll tailor every mock interview to it.</p>

							<label htmlFor="target-role" className="block text-sm font-medium text-slate-700 mb-1.5">
								Target role
							</label>
							<input
								id="target-role"
								value={role}
								onChange={(e) => setRole(e.target.value)}
								maxLength={120}
								placeholder="e.g. Backend Developer"
								className={`w-full px-4 py-2.5 rounded-xl border bg-white focus:outline-none focus:ring-4 focus:ring-primary/20 ${roleError ? "border-red-300" : "border-slate-200"}`}
								aria-invalid={Boolean(roleError)}
								aria-describedby={roleError ? "role-error" : undefined}
							/>
							{roleError && (
								<p id="role-error" className="mt-1.5 text-xs text-red-500 font-medium">
									{roleError}
								</p>
							)}
							<div className="flex flex-wrap gap-2 mt-3">
								{ROLE_SUGGESTIONS.map((r) => (
									<button
										key={r}
										type="button"
										onClick={() => setRole(r)}
										className={`text-xs px-3 py-1.5 rounded-full border ${role === r ? "bg-primary text-white border-primary" : "border-slate-200 text-slate-600 hover:border-primary"}`}
									>
										{r}
									</button>
								))}
							</div>

							<p className="block text-sm font-medium text-slate-700 mt-6 mb-2">Experience level</p>
							<div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Experience level">
								{LEVELS.map((l) => (
									<button
										key={l.value}
										type="button"
										role="radio"
										aria-checked={level === l.value}
										onClick={() => setLevel(l.value)}
										className={`p-3 rounded-xl border text-left ${level === l.value ? "border-primary bg-primary/5 ring-2 ring-primary/20" : "border-slate-200 hover:border-slate-300"}`}
									>
										<span className="block text-sm font-semibold text-slate-800">{l.label}</span>
										<span className="block text-xs text-slate-500">{l.hint}</span>
									</button>
								))}
							</div>
						</section>
					)}

					{step === 1 && (
						<section>
							<h1 className="text-2xl font-bold text-slate-900">How a mock interview works</h1>
							<ol className="mt-5 space-y-4 text-slate-600">
								<li className="flex gap-3">
									<span className="shrink-0 w-7 h-7 rounded-full bg-primary/10 text-primary text-sm font-bold flex items-center justify-center">1</span>
									<span>Set up an interview: role, company and job description. Add your resume for tailored questions.</span>
								</li>
								<li className="flex gap-3">
									<span className="shrink-0 w-7 h-7 rounded-full bg-primary/10 text-primary text-sm font-bold flex items-center justify-center">2</span>
									<span>Answer each question out loud. We transcribe your speech; your camera stays on to keep the practice realistic (video is never recorded or uploaded).</span>
								</li>
								<li className="flex gap-3">
									<span className="shrink-0 w-7 h-7 rounded-full bg-primary/10 text-primary text-sm font-bold flex items-center justify-center">3</span>
									<span>Get a report with a score, feedback on every answer, and topics to study.</span>
								</li>
							</ol>

							<div className="mt-6 p-4 rounded-2xl bg-slate-50 border border-slate-100">
								<p className="text-sm font-medium text-slate-800 flex items-center gap-2">
									<FaVideo /> <FaMicrophone /> Check your camera and microphone
								</p>
								<p className="text-xs text-slate-500 mt-1 mb-3">Optional: your browser will ask for permission. Works best in Chrome or Edge.</p>
								{deviceCheck === "ok" && <FormMessage type="success">Camera and microphone are working.</FormMessage>}
								{deviceCheck === "denied" && (
									<FormMessage>
										We couldn't access your camera or microphone. Allow access in your browser's site settings before your interview.
									</FormMessage>
								)}
								{deviceCheck !== "ok" && (
									<button
										type="button"
										onClick={checkDevices}
										disabled={deviceCheck === "checking"}
										className="mt-2 text-sm px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60"
									>
										{deviceCheck === "checking" ? "Checking..." : "Test camera & mic"}
									</button>
								)}
							</div>
						</section>
					)}

					{step === 2 && (
						<section className="text-center">
							<div className="w-14 h-14 mx-auto rounded-2xl bg-green-50 text-green-500 flex items-center justify-center mb-4">
								<FaRocket size={22} />
							</div>
							<h1 className="text-2xl font-bold text-slate-900">You're all set!</h1>
							<p className="text-slate-500 mt-2">
								Preparing for <strong className="text-slate-800">{role.trim()}</strong> ({LEVELS.find((l) => l.value === level)?.label}). You can change this anytime.
							</p>
							<div className="mt-6 space-y-3">
								<FormMessage>{error}</FormMessage>
								<button onClick={() => finish("/interview/setup")} disabled={saving} className="btn-primary w-full py-3 disabled:opacity-60">
									{saving ? "Saving..." : "Start my first interview"}
								</button>
								<button
									onClick={() => finish("/dashboard")}
									disabled={saving}
									className="w-full py-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
								>
									Go to my dashboard
								</button>
							</div>
						</section>
					)}

					{step < 2 && (
						<div className="flex justify-between mt-8">
							<button
								type="button"
								onClick={() => setStep((s) => s - 1)}
								disabled={step === 0}
								className="flex items-center gap-2 px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-50 disabled:invisible"
							>
								<FaArrowLeft /> Back
							</button>
							<button type="button" onClick={next} className="btn-primary flex items-center gap-2 px-6 py-2.5">
								Continue <FaArrowRight />
							</button>
						</div>
					)}
				</div>
			</div>
		</div>
	);
}
