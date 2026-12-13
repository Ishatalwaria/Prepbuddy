import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import api from "../lib/api";
import { setErrorTrackingUser } from "../lib/monitoring";

const AuthContext = createContext(null);

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
	const [user, setUser] = useState(null);
	// True only until Firebase reports the initial session state.
	const [loading, setLoading] = useState(true);
	// The app's own profile (onboarding status, goals). null until loaded.
	const [profile, setProfile] = useState(null);
	const [profileLoading, setProfileLoading] = useState(false);
	const [profileError, setProfileError] = useState(false);
	// Firebase mutates the same User object on reload(); bump this to re-render.
	const [, setVersion] = useState(0);

	const refreshProfile = useCallback(async () => {
		if (!auth.currentUser) return null;
		setProfileLoading(true);
		setProfileError(false);
		try {
			const { data } = await api.get("/user/me");
			setProfile(data);
			return data;
		} catch (err) {
			console.error("Could not load profile:", err);
			setProfileError(true);
			return null;
		} finally {
			setProfileLoading(false);
		}
	}, []);

	useEffect(() => {
		const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
			setUser(firebaseUser || null);
			setProfile(null);
			setErrorTrackingUser(firebaseUser);
			setLoading(false);
			if (firebaseUser) refreshProfile();
		});
		return unsubscribe;
	}, [refreshProfile]);

	/** Re-reads the Firebase user (e.g. after verifying email) and refreshes the ID token claims. */
	const refreshUser = useCallback(async () => {
		if (!auth.currentUser) return null;
		await auth.currentUser.reload();
		await auth.currentUser.getIdToken(true);
		setUser(auth.currentUser);
		setVersion((v) => v + 1);
		return auth.currentUser;
	}, []);

	const logout = async () => {
		try {
			await auth.signOut();
		} catch (error) {
			console.error("Logout failed:", error);
		}
	};

	return (
		<AuthContext.Provider
			value={{
				user,
				setUser,
				loading,
				isLoggedIn: Boolean(user),
				logout,
				profile,
				setProfile,
				profileLoading,
				profileError,
				refreshProfile,
				refreshUser,
			}}
		>
			{children}
		</AuthContext.Provider>
	);
};
