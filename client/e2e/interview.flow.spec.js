import { expect, test } from "@playwright/test";
import { stubFirebaseAuth } from "./support/auth.js";

/*
 * The core product flow, signed in, end to end against the real API:
 * sign in -> onboarding -> interview setup (no resume) -> answer every question
 * -> background grading -> report.
 * Runs with `npm run e2e:flow` (see playwright.flow.config.js).
 */
test("a signed-in user completes a mock interview and gets a graded report", async ({ page }) => {
	const user = { uid: `e2e-${Date.now()}`, email: "flow@e2e.test", name: "Flow Tester" };
	await stubFirebaseAuth(page, user);

	// Sign in. A new account is sent to onboarding first.
	await page.goto("/login");
	await page.getByLabel(/email address/i).fill(user.email);
	await page.getByLabel(/^password$/i).fill("not-a-real-password");
	await page.getByRole("button", { name: /^sign in$/i }).click();
	await expect(page).toHaveURL(/\/onboarding$/);

	// Onboarding: target role and level, then straight into the first interview.
	await page.getByLabel(/role/i).fill("Backend Developer");
	await page.getByRole("radio", { name: /^junior/i }).click();
	await page.getByRole("button", { name: /continue/i }).click();
	await page.getByRole("button", { name: /continue/i }).click();
	await page.getByRole("button", { name: /start my first interview/i }).click();
	await expect(page).toHaveURL(/\/interview\/setup$/);

	// Setup, step 1: basics.
	await page.getByPlaceholder(/frontend specialist role/i).fill("E2E flow interview");
	await page.getByRole("combobox").selectOption("3");
	await page.getByRole("button", { name: /^technical$/i }).click();
	await page.getByRole("button", { name: /next step/i }).click();

	// Step 2: role context.
	await page.getByPlaceholder(/senior backend engineer/i).fill("Backend Developer");
	await page.getByPlaceholder(/acme corp/i).fill("Example Corp");
	await page.getByRole("button", { name: /^junior$/i }).click();
	await page.getByPlaceholder(/company's domain/i).fill("A payments startup.");
	await page.getByPlaceholder(/paste the jd/i).fill("Node.js, REST APIs, MongoDB, caching");
	await page.getByRole("button", { name: /next step/i }).click();

	// Step 3: no resume (it's optional), just focus areas.
	await expect(page.getByText(/\(optional\)/i)).toBeVisible();
	await page.getByPlaceholder(/focus on/i).fill("API design and database indexing");
	await page.getByRole("button", { name: /start interview/i }).click();
	await expect(page).toHaveURL(/\/interview\/[a-f0-9]{24}$/);

	// Answer all three questions by typing.
	const answers = [
		"I would design paginated REST endpoints with validation and authorization, because it keeps the API predictable and secure.",
		"I would add indexes on the fields used in filters and sorts, and use caching for hot reads, so latency drops under load.",
		"I would profile the slow queries first, then fix the worst one, for example with an index, and measure the result.",
	];
	for (const [i, text] of answers.entries()) {
		await expect(page.getByText(`Question ${i + 1} of 3`)).toBeVisible();
		await page.getByPlaceholder(/speak or type your answer/i).fill(text);
		const last = i === answers.length - 1;
		await page.getByRole("button", { name: last ? /finish interview/i : /next question/i }).click();
	}

	// Grading runs in the background; the report page polls until it is done.
	await expect(page).toHaveURL(/\/interview\/report\/[a-f0-9]{24}$/);
	await expect(page.getByText(/overall score/i)).toBeVisible({ timeout: 30_000 });
	await expect(page.getByRole("heading", { name: /performance summary/i })).toBeVisible();

	// Every answer is reviewed, and the offline grader is labelled honestly.
	await page.getByText(/^Question 1:/).click();
	await expect(page.getByText(/\/100$/).first()).toBeVisible();
	await expect(page.getByText("Estimated").first()).toBeVisible();
	await expect(page.getByText(/^Question 3:/)).toBeVisible();

	// The dashboard lists the finished interview.
	await page.goto("/dashboard");
	await expect(page.getByText("E2E flow interview")).toBeVisible();
});
