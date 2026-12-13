import { v2 as cloudinary } from "cloudinary";
import { Readable } from "node:stream";
import env, { features } from "../config/env.js";

if (features.cloudinary) {
	cloudinary.config({
		cloud_name: env.CLOUDINARY_CLOUD_NAME,
		api_key: env.CLOUDINARY_API_KEY,
		api_secret: env.CLOUDINARY_API_SECRET,
		secure: true,
	});
}

const uploadBuffer = (buffer, options) =>
	new Promise((resolve, reject) => {
		const stream = cloudinary.uploader.upload_stream(options, (error, result) =>
			error ? reject(error) : resolve(result)
		);
		Readable.from(buffer).pipe(stream);
	});

/**
 * Resumes contain personal data, so they are stored as "authenticated" assets:
 * they can only be fetched through a signed URL the server generates.
 */
export const uploadResume = async (buffer) => {
	const result = await uploadBuffer(buffer, {
		resource_type: "raw",
		type: "authenticated",
		folder: "prepbuddy/resumes",
		format: "pdf",
	});
	return result.public_id;
};

export const signedResumeUrl = (publicId) =>
	cloudinary.url(publicId, {
		resource_type: "raw",
		type: "authenticated",
		sign_url: true,
		secure: true,
	});

export const uploadAvatar = async (buffer) => {
	const result = await uploadBuffer(buffer, {
		resource_type: "image",
		folder: "prepbuddy/avatars",
		format: "jpg",
		transformation: [{ width: 512, height: 512, crop: "fill", gravity: "faces" }],
	});
	return { url: result.secure_url, publicId: result.public_id };
};

/** Deletes stored files (best effort). Used when a user deletes their account. */
export const deleteAssets = async ({ resumes = [], avatars = [] }) => {
	if (!features.cloudinary) return;
	const jobs = [];
	if (resumes.length) jobs.push(cloudinary.api.delete_resources(resumes, { resource_type: "raw", type: "authenticated" }));
	if (avatars.length) jobs.push(cloudinary.api.delete_resources(avatars, { resource_type: "image" }));
	const results = await Promise.allSettled(jobs);
	for (const r of results) if (r.status === "rejected") console.error("Cloudinary cleanup failed:", r.reason?.message || r.reason);
};

export default cloudinary;
