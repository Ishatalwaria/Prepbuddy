import { lazy, Suspense } from "react";
import { createBrowserRouter } from "react-router-dom";
import App from "./App";
import Home from "./pages/Home";
import ProtectedRoute from "./components/ProtectedRoute";
import LoadingScreen from "./components/LoadingScreen";
import { RouteError } from "./components/ErrorFallback";

// Pages are split into their own chunks. The interview page pulls in TensorFlow
// (several MB), so it must not be part of the bundle every visitor downloads.
const Login = lazy(() => import("./pages/Login"));
const SignUp = lazy(() => import("./pages/SignUp"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const VerifyEmail = lazy(() => import("./pages/VerifyEmail"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const SetupForm = lazy(() => import("./pages/CreateInterview"));
const Interview = lazy(() => import("./pages/Interview"));
const InterviewReport = lazy(() => import("./pages/Report"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Resources = lazy(() => import("./pages/Resources"));
const About = lazy(() => import("./pages/About"));
const Contact = lazy(() => import("./pages/Contact"));
const Profile = lazy(() => import("./pages/Profile"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Terms = lazy(() => import("./pages/Terms"));
const NotFound = lazy(() => import("./pages/404"));

const page = (element) => <Suspense fallback={<LoadingScreen />}>{element}</Suspense>;
const privatePage = (element, gate = {}) => page(<ProtectedRoute {...gate}>{element}</ProtectedRoute>);

const router = createBrowserRouter([
	{
		path: "/",
		element: <App />,
		// Any crash or failed page load inside the app shows a friendly screen, not a blank page.
		errorElement: <RouteError />,
		children: [
			{
				errorElement: <RouteError />,
				children: [
					{ index: true, element: <Home /> },
					{ path: "login", element: page(<Login />) },
					{ path: "signup", element: page(<SignUp />) },
					{ path: "forgot-password", element: page(<ForgotPassword />) },
					{ path: "verify-email", element: privatePage(<VerifyEmail />, { allowUnverified: true }) },
					{ path: "onboarding", element: privatePage(<Onboarding />, { allowIncompleteOnboarding: true }) },
					{ path: "interview/setup", element: privatePage(<SetupForm />) },
					{ path: "interview/:interviewId", element: privatePage(<Interview />) },
					{ path: "interview/report/:interviewId", element: privatePage(<InterviewReport />) },
					{ path: "dashboard", element: privatePage(<Dashboard />) },
					{ path: "profile", element: privatePage(<Profile />) },
					{ path: "resources", element: page(<Resources />) },
					{ path: "about", element: page(<About />) },
					{ path: "contact", element: page(<Contact />) },
					{ path: "privacy", element: page(<Privacy />) },
					{ path: "terms", element: page(<Terms />) },
					{ path: "*", element: page(<NotFound />) },
				],
			},
		],
	},
]);

export default router;
