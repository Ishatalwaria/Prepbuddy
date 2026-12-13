import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Onboarding from "./Onboarding";
import { renderAt } from "../test/utils";
import api from "../lib/api";

const setProfile = vi.fn();
vi.mock("../context/AuthContext", () => ({
	useAuth: () => ({ user: { displayName: "Asha Rao" }, profile: { name: "Asha Rao" }, setProfile }),
}));
vi.mock("../lib/api", () => ({
	default: { put: vi.fn() },
	apiErrorMessage: (err, fallback) => err?.response?.data?.error || fallback,
}));

describe("Onboarding", () => {
	it("requires a target role before continuing", async () => {
		const user = userEvent.setup();
		renderAt(<Onboarding />, { path: "/onboarding" });
		expect(screen.getByRole("heading", { name: /welcome, asha/i })).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: /continue/i }));
		expect(screen.getByText(/which role you're preparing for/i)).toBeInTheDocument();
		expect(screen.getByLabelText(/target role/i)).toHaveAttribute("aria-invalid", "true");
	});

	it("saves the goal and opens interview setup", async () => {
		api.put.mockResolvedValue({ data: { onboarding_completed: true, target_role: "Backend Developer" } });
		const user = userEvent.setup();
		renderAt(<Onboarding />, { path: "/onboarding" });

		await user.click(screen.getByRole("button", { name: "Backend Developer" }));
		await user.click(screen.getByRole("radio", { name: /mid/i }));
		await user.click(screen.getByRole("button", { name: /continue/i }));
		await user.click(screen.getByRole("button", { name: /continue/i }));
		await user.click(screen.getByRole("button", { name: /start my first interview/i }));

		await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent("/interview/setup"));
		expect(api.put).toHaveBeenCalledWith("/user/me/onboarding", { target_role: "Backend Developer", experience_level: "mid" });
		expect(setProfile).toHaveBeenCalledWith(expect.objectContaining({ onboarding_completed: true }));
	});
});
