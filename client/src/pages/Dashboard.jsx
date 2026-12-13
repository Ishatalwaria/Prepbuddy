import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import api, { apiErrorMessage } from "../lib/api";
import ScoreTrendChart from "../components/ScoreTrendChart";
import InterviewList from "../components/InterviewList";
import { useAuth } from "../context/AuthContext";
import { FaChartLine, FaHistory, FaPlus, FaTrophy } from "react-icons/fa";

export default function Dashboard() {
	const [interviews, setInterviews] = useState([]);
	const [summaryData, setSummaryData] = useState([]);
	const [chartData, setChartData] = useState([]);
	const { user, profile } = useAuth();
	const [status, setStatus] = useState("loading"); // loading | ready | error
	const [error, setError] = useState("");
	const [reloadKey, setReloadKey] = useState(0);

	useEffect(() => {
		if (!user) return;
		const fetchData = async () => {
			setStatus("loading");
			try {
				const [interviewRes, reportRes] = await Promise.all([api.get("/interview"), api.get("/report")]);
				const interviewList = Array.isArray(interviewRes.data) ? interviewRes.data : [];
				const reports = Array.isArray(reportRes.data) ? reportRes.data : [];
				setInterviews(interviewList);

				setChartData(
					[...reports].reverse().map((report) => ({
						date: new Date(report.createdAt).toLocaleDateString(),
						score: Number(report.finalScore) || 0,
						interviewName: report.interviewId?.interview_name || "N/A",
					}))
				);

				const bestScore = reports.length ? Math.max(...reports.map((r) => Number(r.finalScore) || 0)) : 0;

				const totalInterviews = interviewList.length;
				const roleCounts = interviewList
					.map((i) => i.role)
					.reduce((acc, role) => {
						acc[role] = (acc[role] || 0) + 1;
						return acc;
					}, {});
				const mostCommonRole =
					Object.entries(roleCounts).sort(
						(a, b) => b[1] - a[1]
					)[0]?.[0] || "N/A";

				setSummaryData([
					{ title: "Total Interviews", value: totalInterviews, icon: <FaHistory /> },
					{ title: "Best Score", value: `${bestScore.toFixed(1)}%`, icon: <FaTrophy /> },
					{ title: "Most Common Role", value: mostCommonRole, icon: <FaChartLine /> },
				]);
				setStatus("ready");
			} catch (err) {
				setError(apiErrorMessage(err, "Could not load your dashboard."));
				setStatus("error");
			}
		};

		fetchData();
	}, [user, reloadKey]);

	const firstName = (profile?.name || user?.displayName || "").split(" ")[0];

	return (
		<div className="min-h-screen relative bg-slate-50">
            {/* Background enhancement */}
             <div className="absolute top-0 inset-x-0 h-64 bg-gradient-to-b from-primary/5 to-transparent pointer-events-none"></div>

			<main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 relative z-10">
				<div className="mb-10">
					<div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
						<div>
							<h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
								{firstName ? `Hi, ${firstName}` : "Dashboard"}
							</h1>
							<p className="text-slate-500 mt-1">Track your progress and performance.</p>
						</div>
						<Link to="/interview/setup" className="btn-primary px-5 py-2.5 inline-flex items-center justify-center gap-2 self-start sm:self-auto">
							<FaPlus /> New interview
						</Link>
					</div>
				</div>

				{status === "loading" && (
					<div aria-busy="true" aria-label="Loading dashboard" className="space-y-8 animate-pulse">
						<div className="grid grid-cols-1 md:grid-cols-3 gap-6">
							{[0, 1, 2].map((i) => (
								<div key={i} className="h-28 bg-white rounded-2xl border border-slate-100" />
							))}
						</div>
						<div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
							<div className="lg:col-span-2 h-80 bg-white rounded-2xl border border-slate-100" />
							<div className="h-80 bg-white rounded-2xl border border-slate-100" />
						</div>
					</div>
				)}

				{status === "error" && (
					<div role="alert" className="bg-white border border-red-100 rounded-2xl p-8 text-center">
						<p className="text-slate-800 font-medium">{error}</p>
						<button onClick={() => setReloadKey((k) => k + 1)} className="btn-primary px-6 py-2.5 mt-4">
							Try again
						</button>
					</div>
				)}

				{status === "ready" && interviews.length === 0 && (
					<div className="bg-white border border-slate-100 rounded-3xl p-8 sm:p-12 text-center shadow-sm">
						<div className="w-16 h-16 mx-auto rounded-2xl bg-primary/10 text-primary flex items-center justify-center text-2xl mb-4">
							<FaChartLine />
						</div>
						<h2 className="text-xl font-bold text-slate-900">No interviews yet</h2>
						<p className="text-slate-500 mt-2 max-w-md mx-auto">
							Run your first mock interview{profile?.target_role ? ` for ${profile.target_role}` : ""}. It takes about 10 minutes, and your scores and progress will show up here.
						</p>
						<Link to="/interview/setup" className="btn-primary px-6 py-3 inline-flex items-center gap-2 mt-6">
							<FaPlus /> Start your first interview
						</Link>
					</div>
				)}

				{status === "ready" && interviews.length > 0 && (
				<>

                {/* Summary Cards */}
				<div className="mb-10">
					<div className="grid grid-cols-1 md:grid-cols-3 gap-6">
						{summaryData.map((item, index) => (
							<div key={index} className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex items-center justify-between group hover:shadow-lg transition-all duration-300">
                                <div>
                                    <p className="text-sm font-medium text-slate-400 uppercase tracking-wide mb-1">{item.title}</p>
                                    <p className="text-3xl font-bold text-slate-900">{item.value}</p>
                                </div>
                                <div className="w-12 h-12 bg-blue-50 text-primary rounded-xl flex items-center justify-center text-xl group-hover:scale-110 transition-transform">
                                    {item.icon}
                                </div>
							</div>
						))}
					</div>
				</div>

                {/* Main Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                     {/* Left Column: Chart */}
                     <div className="lg:col-span-2 space-y-8">
                        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                            <h2 className="text-lg font-bold text-slate-900 mb-6">Performance Trend</h2>
                            <ScoreTrendChart chartData={chartData} />
                        </div>
                     </div>
                     
                     {/* Right Column: Recent Activity */}
                     <div className="space-y-8 text-black">
                         <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 h-full">
                            <div className="flex items-center justify-between mb-6">
                                <h2 className="text-lg font-bold text-slate-900">Recent Interviews</h2>
                                
                            </div>
                            <InterviewList interviews={interviews} itemsPerPage={3} />
                        </div>
                     </div>
                </div>
				</>
				)}
			</main>
		</div>
	);
}
