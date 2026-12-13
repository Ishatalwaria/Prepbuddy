import { Link } from "react-router-dom";
import LegalPage from "../components/LegalPage";

// Review these terms (ideally with legal advice) before relying on them commercially.
const sections = [
	{
		id: "service",
		title: "The service",
		body: (
			<p>
				PrepBuddy provides AI-assisted mock interviews: tailored practice questions, automated evaluation of your answers, reports and study
				resources. By creating an account or using PrepBuddy you agree to these Terms and to our{" "}
				<Link to="/privacy" className="text-primary hover:underline">
					Privacy Policy
				</Link>
				.
			</p>
		),
	},
	{
		id: "eligibility",
		title: "Eligibility and your account",
		body: (
			<ul>
				<li>You must be at least 16 years old.</li>
				<li>Provide accurate information and keep your login credentials secure. You are responsible for activity on your account.</li>
				<li>Tell us promptly through the contact page if you suspect unauthorised use.</li>
			</ul>
		),
	},
	{
		id: "acceptable-use",
		title: "Acceptable use",
		body: (
			<>
				<p>You agree not to:</p>
				<ul>
					<li>Upload content you don't have the right to share, including other people's resumes or personal data.</li>
					<li>Upload unlawful, harmful or malicious content (including malware).</li>
					<li>Attempt to access other users' data, probe or attack the service, or bypass rate limits or security controls.</li>
					<li>Scrape the service, resell it, or use automated means to generate excessive AI requests.</li>
					<li>Try to manipulate the AI evaluator (for example with prompt injection) or use the service to cheat in real assessments.</li>
				</ul>
			</>
		),
	},
	{
		id: "content",
		title: "Your content",
		body: (
			<p>
				You keep ownership of everything you submit (resumes, answers, profile details). You give PrepBuddy a limited licence to store and
				process that content, including with the AI providers named in the Privacy Policy, only to provide the service to you. You can export
				or delete your content at any time from your profile.
			</p>
		),
	},
	{
		id: "ai-disclaimer",
		title: "AI feedback is guidance only",
		body: (
			<p>
				Questions, scores and feedback are generated automatically and may be incomplete or wrong. They are practice aids, not professional
				career advice, and they do not predict or guarantee the outcome of any real interview or job application.
			</p>
		),
	},
	{
		id: "third-party",
		title: "Third-party resources",
		body: (
			<p>
				The Resources section links to external websites and videos. We don't control them and aren't responsible for their content or
				availability.
			</p>
		),
	},
	{
		id: "availability",
		title: "Availability and changes",
		body: (
			<p>
				We aim to keep PrepBuddy available but don't guarantee uninterrupted service. We may change, limit or discontinue features, and we
				apply fair-use limits (such as the number of interviews per hour) to keep the service available for everyone.
			</p>
		),
	},
	{
		id: "termination",
		title: "Termination",
		body: (
			<p>
				You may delete your account at any time (Profile → Delete my account). We may suspend or close accounts that breach these Terms or put
				the service or other users at risk.
			</p>
		),
	},
	{
		id: "liability",
		title: "Disclaimer and limitation of liability",
		body: (
			<p>
				PrepBuddy is provided "as is" without warranties of any kind. To the maximum extent permitted by law, PrepBuddy is not liable for
				indirect, incidental or consequential damages, or for loss of data, opportunities or profits, arising from your use of the service.
			</p>
		),
	},
	{
		id: "law",
		title: "Governing law",
		body: <p>These Terms are governed by the laws of India, without regard to conflict-of-law rules.</p>,
	},
	{
		id: "contact",
		title: "Changes and contact",
		body: (
			<p>
				We may update these Terms; the date above shows the latest version, and continued use means you accept the changes. Questions? Reach
				us through the{" "}
				<Link to="/contact" className="text-primary hover:underline">
					contact page
				</Link>
				.
			</p>
		),
	},
];

export default function Terms() {
	return <LegalPage title="Terms of Service" updated="12 December 2026" sections={sections} />;
}
