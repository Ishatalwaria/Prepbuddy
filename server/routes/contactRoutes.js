import express from "express";
import nodemailer from "nodemailer";
import { z } from "zod";
import env, { features } from "../config/env.js";
import { validate } from "../middleware/validate.js";
import { escapeHtml } from "../utils/escapeHtml.js";
import { serviceUnavailable } from "../utils/httpError.js";

const contactSchema = z.object({
	name: z.string().trim().min(1).max(100),
	email: z.string().trim().email().max(200),
	subject: z.string().trim().min(1).max(200),
	category: z.string().trim().max(50).optional().default("general"),
	message: z.string().trim().min(1).max(5000),
	// Honeypot: real users never see or fill this field; bots often do.
	website: z.string().max(0, "Invalid submission").optional(),
});

let transporter;
const getTransporter = () => {
	if (transporter) return transporter;
	const timeouts = { connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000 };
	const auth = { user: env.SMTP_USER, pass: env.SMTP_PASS };
	transporter = env.SMTP_HOST
		? nodemailer.createTransport({
				host: env.SMTP_HOST,
				port: env.SMTP_PORT,
				secure: env.SMTP_SECURE ?? env.SMTP_PORT === 465,
				auth,
				...timeouts,
			})
		: nodemailer.createTransport({ service: env.EMAIL_SERVICE || "gmail", auth, ...timeouts });
	return transporter;
};

/** For tests: inject a fake transport. */
export const setTransporter = (t) => {
	transporter = t;
};

export const contactRouter = (limiters) => {
	const router = express.Router();

	router.post("/", limiters.contact, validate(contactSchema), async (req, res) => {
		if (!features.email && !transporter) throw serviceUnavailable("Email service is not configured");
		const { name, email, subject, category, message } = req.valid.body;
		const safe = { name: escapeHtml(name), email: escapeHtml(email), category: escapeHtml(category) };

		try {
			await getTransporter().sendMail({
				from: env.SMTP_USER,
				replyTo: email,
				to: env.EMAIL_RECEIVER || env.SMTP_USER,
				// Strip newlines so the subject cannot inject extra mail headers.
				subject: `[PrepBuddy ${category}] ${subject}`.replace(/[\r\n]+/g, " ").slice(0, 250),
				text: `From: ${name} <${email}>\nCategory: ${category}\n\n${message}`,
				html: `
					<h3>PrepBuddy: new contact message</h3>
					<p><strong>Name:</strong> ${safe.name}</p>
					<p><strong>Email:</strong> ${safe.email}</p>
					<p><strong>Category:</strong> ${safe.category}</p>
					<p><strong>Subject:</strong> ${escapeHtml(subject)}</p>
					<p style="white-space:pre-wrap">${escapeHtml(message)}</p>
				`,
			});
		} catch (err) {
			console.error("Contact email failed:", err?.message || err);
			throw serviceUnavailable("Could not send your message right now. Please try again later.");
		}
		res.json({ message: "Message sent successfully" });
	});

	return router;
};
