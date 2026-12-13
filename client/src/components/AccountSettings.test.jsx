import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AccountSettings from "./AccountSettings";
import { renderAt } from "../test/utils";
import api from "../lib/api";

const logout = vi.fn();
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ logout }) }));
vi.mock("../lib/api", () => ({
	default: { get: vi.fn(), delete: vi.fn() },
	apiErrorMessage: (err, fallback) => err?.response?.data?.error || fallback,
}));

const openDialog = async (user) => {
	renderAt(<AccountSettings />, { path: "/profile" });
	await user.click(screen.getByRole("button", { name: /delete my account/i }));
	return screen.getByRole("dialog");
};

describe("AccountSettings: delete account", () => {
	beforeEach(() => {
		logout.mockReset();
		api.delete.mockReset();
	});

	it("only enables deletion after typing DELETE exactly", async () => {
		const user = userEvent.setup();
		await openDialog(user);
		const confirm = screen.getByRole("button", { name: /^delete account$/i });
		expect(confirm).toBeDisabled();
		await user.type(screen.getByLabelText(/type delete/i), "delete");
		expect(confirm).toBeDisabled();
		await user.clear(screen.getByLabelText(/type delete/i));
		await user.type(screen.getByLabelText(/type delete/i), "DELETE");
		expect(confirm).toBeEnabled();
	});

	it("deletes, logs out and leaves the account area", async () => {
		api.delete.mockResolvedValue({ data: { success: true } });
		const user = userEvent.setup();
		await openDialog(user);
		await user.type(screen.getByLabelText(/type delete/i), "DELETE");
		await user.click(screen.getByRole("button", { name: /^delete account$/i }));

		await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent("/"));
		expect(api.delete).toHaveBeenCalledWith("/user/me", { data: { confirm: "DELETE" } });
		expect(logout).toHaveBeenCalled();
	});

	it("shows the server's error and keeps the user signed in when deletion fails", async () => {
		api.delete.mockRejectedValue({ response: { data: { error: "Please try again later" } } });
		const user = userEvent.setup();
		await openDialog(user);
		await user.type(screen.getByLabelText(/type delete/i), "DELETE");
		await user.click(screen.getByRole("button", { name: /^delete account$/i }));

		expect(await screen.findByText("Please try again later")).toBeInTheDocument();
		expect(logout).not.toHaveBeenCalled();
	});
});
