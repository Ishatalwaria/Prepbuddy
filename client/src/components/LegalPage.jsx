import { useEffect } from "react";

/** Readable long-form layout for legal pages, with a table of contents. */
export default function LegalPage({ title, updated, intro, sections }) {
	useEffect(() => {
		document.title = `${title} · PrepBuddy`;
		return () => {
			document.title = "PrepBuddy";
		};
	}, [title]);

	return (
		<div className="bg-slate-50 min-h-screen py-10 sm:py-16 px-4">
			<article className="max-w-3xl mx-auto bg-white rounded-3xl border border-slate-100 shadow-sm p-6 sm:p-10">
				<header className="mb-8">
					<h1 className="text-3xl font-bold text-slate-900">{title}</h1>
					<p className="text-sm text-slate-500 mt-2">Last updated: {updated}</p>
					{intro && <p className="text-slate-600 mt-4 leading-relaxed">{intro}</p>}
				</header>

				<nav aria-label="Contents" className="mb-10 p-4 rounded-2xl bg-slate-50 border border-slate-100">
					<p className="text-sm font-semibold text-slate-800 mb-2">Contents</p>
					<ol className="list-decimal list-inside text-sm text-primary space-y-1">
						{sections.map((s) => (
							<li key={s.id}>
								<a href={`#${s.id}`} className="hover:underline">
									{s.title}
								</a>
							</li>
						))}
					</ol>
				</nav>

				{sections.map((s, i) => (
					<section key={s.id} id={s.id} className="mb-8 scroll-mt-24">
						<h2 className="text-xl font-semibold text-slate-900 mb-3">
							{i + 1}. {s.title}
						</h2>
						<div className="text-slate-600 leading-relaxed space-y-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-1.5 [&_strong]:text-slate-800">
							{s.body}
						</div>
					</section>
				))}
			</article>
		</div>
	);
}
