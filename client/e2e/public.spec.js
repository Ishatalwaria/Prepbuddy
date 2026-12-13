import { expect, test } from "@playwright/test";

test.describe("public pages", () => {
	test("home page loads and links to the legal pages", async ({ page }) => {
		await page.goto("/");
		await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
		await page.locator("footer").getByRole("link", { name: /privacy/i }).first().click();
		await expect(page).toHaveURL(/\/privacy$/);
		await expect(page.getByRole("heading", { name: "Privacy Policy" })).toBeVisible();
		await page.goto("/terms");
		await expect(page.getByRole("heading", { name: "Terms of Service" })).toBeVisible();
	});

	test("unknown routes show the custom 404 page", async ({ page }) => {
		await page.goto("/this/does/not/exist");
		await expect(page.getByText("404")).toBeVisible();
	});

	for (const path of ["/dashboard", "/profile", "/onboarding", "/interview/setup"]) {
		test(`signed-out visitors to ${path} are sent to login`, async ({ page }) => {
			await page.goto(path);
			await expect(page).toHaveURL(/\/login$/);
		});
	}

	test("login links to password reset, which validates the email", async ({ page }) => {
		await page.goto("/login");
		await page.getByRole("link", { name: /forgot password/i }).click();
		await expect(page).toHaveURL(/\/forgot-password$/);
		await page.getByLabel(/email address/i).fill("not-an-email");
		await page.getByRole("button", { name: /send reset link/i }).click();
		await expect(page.getByText(/valid email address/i)).toBeVisible();
	});

	test("signup shows the terms and privacy notice", async ({ page }) => {
		await page.goto("/signup");
		// Scoped to the form card: the footer has links with the same names.
		const notice = page.getByText(/by creating an account you agree/i);
		await expect(notice.getByRole("link", { name: "Terms of Service" })).toBeVisible();
		await expect(notice.getByRole("link", { name: "Privacy Policy" })).toBeVisible();
	});
});

test.describe("layout", () => {
	for (const path of ["/", "/login", "/signup", "/forgot-password", "/privacy", "/resources", "/contact"]) {
		test(`${path} has no horizontal scrolling`, async ({ page }) => {
			await page.goto(path);
			await page.waitForLoadState("networkidle");
			const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
			expect(overflow).toBeLessThanOrEqual(1);
		});
	}
});
