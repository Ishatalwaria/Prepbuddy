import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import ProtectedRoute from "./ProtectedRoute";
import { renderAt } from "../test/utils";
import { useAuth } from "../context/AuthContext";

vi.mock("../context/AuthContext", () => ({ useAuth: vi.fn() }));

const verified = { emailVerified: true, providerData: [{ providerId: "password" }] };
const unverified = { emailVerified: false, providerData: [{ providerId: "password" }] };
const onboarded = { onboarding_completed: true };

const renderGate = (props = {}) => renderAt(<ProtectedRoute {...props}><p>secret page</p></ProtectedRoute>, { path: "/dashboard" });
const auth = (state) => useAuth.mockReturnValue({ user: null, loading: false, profile: null, profileLoading: false, profileError: null, ...state });
const location = () => screen.getByTestId("location").textContent;

describe("ProtectedRoute", () => {
	beforeEach(() => useAuth.mockReset());

	it("waits while the session is restored", () => {
		auth({ loading: true });
		renderGate();
		expect(screen.queryByText("secret page")).not.toBeInTheDocument();
		expect(screen.getByText(/checking your session/i)).toBeInTheDocument();
	});

	it("sends signed-out users to login", () => {
		auth({});
		renderGate();
		expect(location()).toBe("/login");
	});

	it("sends unverified email accounts to verify their email", () => {
		auth({ user: unverified, profile: onboarded });
		renderGate();
		expect(location()).toBe("/verify-email");
	});

	it("lets unverified users see the verify page itself", () => {
		auth({ user: unverified });
		renderGate({ allowUnverified: true });
		expect(screen.getByText("secret page")).toBeInTheDocument();
	});

	it("sends users who skipped onboarding to onboarding", () => {
		auth({ user: verified, profile: { onboarding_completed: false } });
		renderGate();
		expect(location()).toBe("/onboarding");
	});

	it("shows the page to verified, onboarded users", () => {
		auth({ user: verified, profile: onboarded });
		renderGate();
		expect(screen.getByText("secret page")).toBeInTheDocument();
	});

	it("doesn't trap users when the profile API is down", () => {
		auth({ user: verified, profileError: "down" });
		renderGate();
		expect(screen.getByText("secret page")).toBeInTheDocument();
	});
});
