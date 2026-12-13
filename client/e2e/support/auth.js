/**
 * Signs a browser test in without a real Firebase project.
 *
 * The Firebase JS SDK talks to Google's Identity Toolkit REST API. These routes
 * answer those calls with a stub user whose ID token is shaped like a real one
 * ("<header>.<payload>.e2e") but unsigned. The e2e API server
 * (server/scripts/e2e-server.js, E2E_AUTH_STUB=true) accepts exactly these tokens.
 */
const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");

export const stubIdToken = ({ uid, email, name }) => {
	const now = Math.floor(Date.now() / 1000);
	return [
		b64url({ alg: "none", typ: "JWT" }),
		b64url({
			iss: "https://securetoken.google.com/e2e-placeholder",
			aud: "e2e-placeholder",
			auth_time: now,
			user_id: uid,
			sub: uid,
			iat: now,
			exp: now + 3600,
			email,
			name,
			email_verified: true,
			firebase: { identities: { email: [email] }, sign_in_provider: "password" },
		}),
		"e2e",
	].join(".");
};

/** Routes Firebase Auth calls for this page to a stub account. */
export const stubFirebaseAuth = async (page, user) => {
	const idToken = stubIdToken(user);
	const account = {
		localId: user.uid,
		email: user.email,
		displayName: user.name,
		emailVerified: true,
		providerUserInfo: [{ providerId: "password", email: user.email, federatedId: user.email, rawId: user.email }],
		createdAt: String(Date.now()),
		lastLoginAt: String(Date.now()),
	};
	const json = (route, body) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

	await page.route("https://identitytoolkit.googleapis.com/**", (route) => {
		const url = route.request().url();
		if (url.includes("accounts:signInWithPassword")) {
			return json(route, {
				kind: "identitytoolkit#VerifyPasswordResponse",
				localId: user.uid,
				email: user.email,
				displayName: user.name,
				idToken,
				registered: true,
				refreshToken: "e2e-refresh-token",
				expiresIn: "3600",
			});
		}
		if (url.includes("accounts:lookup")) return json(route, { kind: "identitytoolkit#GetAccountInfoResponse", users: [account] });
		return json(route, {});
	});
	await page.route("https://securetoken.googleapis.com/**", (route) =>
		json(route, {
			access_token: idToken,
			id_token: idToken,
			refresh_token: "e2e-refresh-token",
			expires_in: "3600",
			token_type: "Bearer",
			user_id: user.uid,
		})
	);
};
