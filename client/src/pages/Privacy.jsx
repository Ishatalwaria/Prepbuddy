import { Link } from "react-router-dom";
import LegalPage from "../components/LegalPage";

// Keep this page in sync with what the app actually does with data.
// Review it (ideally with legal advice) before relying on it commercially.
const sections = [
	{
		id: "collect",
		title: "Information we collect",
		body: (
			<>
				<ul>
					<li>
						<strong>Account information</strong>: your name, email address and sign-in method (email/password, Google or GitHub), handled by
						Firebase Authentication. We never see or store your password.
					</li>
					<li>
						<strong>Profile information</strong> you choose to add: target role, experience level, address, links (LinkedIn, GitHub,
						portfolio), education, projects, skills, achievements and a profile photo.
					</li>
					<li>
						<strong>Resumes</strong> you upload: the PDF file, the text we extract from it, an AI-generated summary, and searchable excerpts
						used to tailor your questions.
					</li>
					<li>
						<strong>Interview content</strong>: interview settings (role, company, job description), the questions, the text of your answers,
						and the scores and feedback we generate.
					</li>
					<li>
						<strong>Contact form messages</strong>: your name, email and message.
					</li>
					<li>
						<strong>Technical data</strong>: anonymous page-view statistics and, if something breaks, error reports (see below).
					</li>
				</ul>
			</>
		),
	},
	{
		id: "camera-mic",
		title: "Camera and microphone",
		body: (
			<>
				<p>
					During a mock interview your <strong>camera</strong> is used for practice proctoring (for example, noticing a phone in view). This
					analysis runs <strong>entirely in your browser</strong>. Video is never recorded, stored or uploaded to us.
				</p>
				<p>
					Your <strong>microphone</strong> is used to transcribe your spoken answers with your browser's built-in speech recognition. In some
					browsers (including Google Chrome) the browser sends audio to its vendor's speech service (Google) to produce the transcript. We
					receive only the resulting text. You can type your answers instead if you prefer.
				</p>
			</>
		),
	},
	{
		id: "use",
		title: "How we use your information",
		body: (
			<ul>
				<li>To create your account and keep you signed in.</li>
				<li>To generate interview questions tailored to your role, job description and resume.</li>
				<li>To evaluate your answers and produce feedback, scores and reports.</li>
				<li>To respond to messages you send us.</li>
				<li>To keep the service secure (for example rate limiting and abuse prevention) and to fix bugs.</li>
			</ul>
		),
	},
	{
		id: "ai",
		title: "AI processing",
		body: (
			<p>
				Your resume text, interview settings and answers are sent to Google's Gemini API to generate questions, summaries and feedback, and
				are processed by Google under the Gemini API terms. Don't include information in your answers or resume that you don't want processed
				this way. AI feedback can be inaccurate; treat it as practice guidance, not a professional assessment.
			</p>
		),
	},
	{
		id: "sharing",
		title: "Service providers we share data with",
		body: (
			<>
				<p>We do not sell your personal data or use it for advertising. We share it only with providers that run the service for us:</p>
				<ul>
					<li>
						<strong>Google Firebase</strong>: authentication.
					</li>
					<li>
						<strong>MongoDB Atlas</strong>: database hosting.
					</li>
					<li>
						<strong>Google Gemini API</strong>: AI question generation and feedback.
					</li>
					<li>
						<strong>Cloudinary</strong>: storage of resumes (private) and profile photos.
					</li>
					<li>
						<strong>Vercel</strong> and <strong>Render</strong>: website and API hosting; Vercel Web Analytics for anonymous, cookieless
						page-view statistics.
					</li>
					<li>
						<strong>Sentry</strong>: error reports, which contain technical details and an anonymous account identifier, never your
						answers, resume or email.
					</li>
					<li>
						<strong>Google (Gmail)</strong>: delivering contact form messages.
					</li>
				</ul>
				<p>We may also disclose information if required by law.</p>
			</>
		),
	},
	{
		id: "cookies",
		title: "Cookies and local storage",
		body: (
			<p>
				We do not use advertising or cross-site tracking cookies. Firebase stores your sign-in session in your browser's local storage so you
				stay logged in. Our analytics are cookieless and do not identify you.
			</p>
		),
	},
	{
		id: "retention",
		title: "Retention and deletion",
		body: (
			<p>
				We keep your data while your account exists. When you delete your account (Profile → <strong>Delete my account</strong>), we immediately
				delete your profile, interviews, reports, stored resume files, resume excerpts and your login. Copies may remain in encrypted database
				backups for up to 30 days before they are overwritten.
			</p>
		),
	},
	{
		id: "rights",
		title: "Your rights",
		body: (
			<>
				<p>Depending on where you live (for example under India's Digital Personal Data Protection Act, 2023 or the EU GDPR) you can:</p>
				<ul>
					<li>
						<strong>Access</strong> your data: Profile → <strong>Download my data</strong>.
					</li>
					<li>
						<strong>Correct</strong> it: edit your profile at any time.
					</li>
					<li>
						<strong>Delete</strong> it: Profile → <strong>Delete my account</strong>.
					</li>
					<li>
						Ask questions or raise a concern through our <Link to="/contact" className="text-primary hover:underline">contact page</Link>.
					</li>
				</ul>
			</>
		),
	},
	{
		id: "security",
		title: "Security",
		body: (
			<p>
				Data is encrypted in transit (HTTPS). Access to your interviews, reports and resume is restricted to your account and enforced on every
				request, resumes are stored as private files, and sensitive endpoints are rate limited. No system is perfectly secure, so please use a
				strong, unique password.
			</p>
		),
	},
	{
		id: "children",
		title: "Children",
		body: <p>PrepBuddy is not intended for children under 16, and we do not knowingly collect their data.</p>,
	},
	{
		id: "changes",
		title: "Changes to this policy",
		body: <p>If we make significant changes we will update the date above and, where appropriate, notify you in the app.</p>,
	},
];

export default function Privacy() {
	return (
		<LegalPage
			title="Privacy Policy"
			updated="12 December 2026"
			intro="This policy explains what PrepBuddy collects, why, who processes it, and the choices you have. We collect only what we need to run mock interviews for you."
			sections={sections}
		/>
	);
}
