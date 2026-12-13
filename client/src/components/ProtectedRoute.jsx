import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { needsEmailVerification } from "../utils/authErrors";
import LoadingScreen from "./LoadingScreen";

/**
 * Gate for signed-in pages, applied in order:
 *   1. wait for Firebase to restore the session
 *   2. not signed in              -> /login (and come back afterwards)
 *   3. email not verified         -> /verify-email
 *   4. onboarding not finished    -> /onboarding
 * `allowUnverified` / `allowIncompleteOnboarding` mark the pages that are steps 3 and 4.
 */
const ProtectedRoute = ({ children, allowUnverified = false, allowIncompleteOnboarding = false }) => {
	const { user, loading, profile, profileLoading, profileError } = useAuth();
	const location = useLocation();

	if (loading) return <LoadingScreen message="Checking your session..." />;
	if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

	if (needsEmailVerification(user) && !allowUnverified) {
		return <Navigate to="/verify-email" replace />;
	}
	if (allowUnverified) return children;

	// If the profile can't be loaded (API down), don't trap the user: let the page show its own error.
	if (!profile && !profileError) {
		return <LoadingScreen message={profileLoading ? "Loading your profile..." : "Checking your session..."} />;
	}
	if (profile && !profile.onboarding_completed && !allowIncompleteOnboarding) {
		return <Navigate to="/onboarding" replace />;
	}
	return children;
};

export default ProtectedRoute;
