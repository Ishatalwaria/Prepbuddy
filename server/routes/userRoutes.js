import express from "express";
import { Readable } from "node:stream";
import { z } from "zod";
import User from "../models/UserModel.js";
import { features } from "../config/env.js";
import { authenticated } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { avatarUpload, isImage } from "../middleware/upload.js";
import { deleteAssets, signedResumeUrl, uploadAvatar } from "../utils/cloudinary.js";
import { deleteAccount, exportUserData } from "../services/accountService.js";
import { EXPERIENCE_LEVELS } from "../models/InterviewModel.js";
import { badRequest, notFound, serviceUnavailable } from "../utils/httpError.js";

const DETAIL_FIELDS = [
	"education",
	"projects",
	"projects_links",
	"experience",
	"experience_company",
	"last_company",
	"skills",
	"skills_expertise",
	"achievements",
	"achievements_links",
];
const LINK_FIELDS = ["linkedin", "github", "portfolio"];

export const toPublicUser = (user) => {
	const links = user.profile_links || {};
	const details = user.profile_details || {};
	return {
		id: user._id,
		name: user.name,
		email: user.email ?? null,
		tier: user.tier,
		address: user.address,
		avatar_url: user.avatar_url || null,
		onboarding_completed: Boolean(user.onboarding_completed),
		target_role: user.target_role || "",
		experience_level: user.experience_level || "fresher",
		profile_links: Object.fromEntries(LINK_FIELDS.map((f) => [f, links[f] || ""])),
		has_resume: Boolean(user.resume_public_id),
		resume_updated_at: user.resume_updated_at,
		resume_summary: user.resume_summary,
		profile_details: Object.fromEntries(DETAIL_FIELDS.map((f) => [f, details[f] || ""])),
		created_at: user.created_at,
	};
};

/** Accepts "github.com/me" or a full http(s) URL. Anything else (e.g. javascript:) is rejected. */
const link = z
	.string()
	.trim()
	.max(300)
	.transform((v, ctx) => {
		if (!v) return "";
		const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v}`;
		try {
			const url = new URL(withScheme);
			if (!["http:", "https:"].includes(url.protocol)) throw new Error();
			return url.toString();
		} catch {
			ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Must be a valid URL" });
			return z.NEVER;
		}
	});

const profileSchema = z.object({
	name: z.string().trim().min(1).max(120).optional(),
	address: z.string().trim().max(300).optional(),
	...Object.fromEntries(LINK_FIELDS.map((f) => [f, link.optional()])),
	...Object.fromEntries(DETAIL_FIELDS.map((f) => [f, z.string().max(4000).optional()])),
});

const onboardingSchema = z.object({
	target_role: z.string().trim().min(2, "Tell us the role you're preparing for").max(120),
	experience_level: z.enum(EXPERIENCE_LEVELS),
});

const deleteSchema = z.object({
	confirm: z.literal("DELETE", { message: 'Type "DELETE" to confirm' }),
});

export const userRouter = () => {
	const router = express.Router();
	router.use(authenticated);

	router.get("/me", (req, res) => {
		res.json(toPublicUser(req.user));
	});

	router.put("/me", avatarUpload.single("avatar"), validate(profileSchema), async (req, res) => {
		const body = req.valid.body;
		const updates = {};
		if (body.name !== undefined) updates.name = body.name;
		if (body.address !== undefined) updates.address = body.address;
		for (const f of LINK_FIELDS) if (body[f] !== undefined) updates[`profile_links.${f}`] = body[f];
		for (const f of DETAIL_FIELDS) if (body[f] !== undefined) updates[`profile_details.${f}`] = body[f];

		if (req.file) {
			if (!isImage(req.file.buffer)) throw badRequest("Avatar must be a JPEG, PNG or WebP image");
			if (!features.cloudinary) throw serviceUnavailable("Image uploads are not configured");
			const avatar = await uploadAvatar(req.file.buffer);
			updates.avatar_url = avatar.url;
			updates.avatar_public_id = avatar.publicId;
			// Remove the previous avatar so replaced photos don't pile up.
			if (req.user.avatar_public_id) await deleteAssets({ avatars: [req.user.avatar_public_id] });
		}

		const user = Object.keys(updates).length
			? await User.findByIdAndUpdate(req.user._id, { $set: updates }, { returnDocument: "after", runValidators: true })
			: req.user;
		res.json(toPublicUser(user));
	});

	/**
	 * Streams the user's latest resume. Resumes are private Cloudinary assets, so the
	 * server signs the URL; the client must send its token in the Authorization header
	 * (fetch it as a blob), never in the query string.
	 */
	router.get("/me/resume", async (req, res) => {
		if (!req.user.resume_public_id || !features.cloudinary) throw notFound("Resume not found");
		const upstream = await fetch(signedResumeUrl(req.user.resume_public_id));
		if (!upstream.ok || !upstream.body) throw notFound("Resume not found");
		res.setHeader("Content-Type", "application/pdf");
		res.setHeader("Content-Disposition", 'inline; filename="resume.pdf"');
		res.setHeader("Cache-Control", "private, no-store");
		Readable.fromWeb(upstream.body).pipe(res);
	});

	/** First-run onboarding: saves the user's goal and marks onboarding done. */
	router.put("/me/onboarding", validate(onboardingSchema), async (req, res) => {
		const { target_role, experience_level } = req.valid.body;
		const user = await User.findByIdAndUpdate(
			req.user._id,
			{ $set: { target_role, experience_level, onboarding_completed: true } },
			{ returnDocument: "after", runValidators: true }
		);
		res.json(toPublicUser(user));
	});

	/** Download everything stored about me, as JSON. */
	router.get("/me/export", async (req, res) => {
		const data = await exportUserData(req.user);
		res.setHeader("Content-Disposition", 'attachment; filename="prepbuddy-my-data.json"');
		res.setHeader("Cache-Control", "no-store");
		res.json(data);
	});

	/**
	 * Permanently deletes the account and all its data. The body must contain
	 * { confirm: "DELETE" } so a stray request can't wipe an account.
	 */
	router.delete("/me", validate(deleteSchema), async (req, res) => {
		await deleteAccount(req.user);
		res.json({ message: "Your account and all your data have been deleted." });
	});

	router.get("/me/summary", (req, res) => {
		const { resume_summary, profile_details } = toPublicUser(req.user);
		res.json({ resume_summary: resume_summary || "", profile_details });
	});

	return router;
};
