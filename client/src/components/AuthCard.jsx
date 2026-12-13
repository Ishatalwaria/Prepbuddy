/** Centered card used by the smaller auth screens (reset password, verify email). */
export default function AuthCard({ icon, title, subtitle, children }) {
	return (
		<div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12 bg-slate-50">
			<div className="w-full max-w-md bg-white/80 backdrop-blur-xl rounded-3xl shadow-xl border border-white/40 p-6 sm:p-8">
				<div className="text-center mb-6">
					{icon && (
						<div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-primary/10 text-primary mb-4">
							{icon}
						</div>
					)}
					<h1 className="text-2xl font-bold text-slate-900">{title}</h1>
					{subtitle && <p className="text-slate-500 mt-2 text-sm">{subtitle}</p>}
				</div>
				{children}
			</div>
		</div>
	);
}

export function FormMessage({ type = "error", children }) {
	if (!children) return null;
	const styles = type === "error" ? "bg-red-50 text-red-700 border-red-200" : "bg-green-50 text-green-700 border-green-200";
	return (
		<p role={type === "error" ? "alert" : "status"} className={`text-sm rounded-xl border px-4 py-3 ${styles}`}>
			{children}
		</p>
	);
}
