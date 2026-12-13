import multer from "multer";
import { badRequest } from "../utils/httpError.js";

const MB = 1024 * 1024;

const make = (maxBytes, allowedMime, label) =>
	multer({
		storage: multer.memoryStorage(),
		limits: { fileSize: maxBytes, files: 1, fields: 30, fieldSize: 20 * 1024 },
		fileFilter: (_req, file, cb) => {
			if (!allowedMime(file.mimetype)) return cb(badRequest(`${label} has an unsupported file type`));
			cb(null, true);
		},
	});

export const resumeUpload = make(5 * MB, (m) => m === "application/pdf", "Resume");
export const avatarUpload = make(3 * MB, (m) => ["image/jpeg", "image/png", "image/webp"].includes(m), "Avatar");

/** The browser-supplied MIME type can be faked, so check the file's real signature. */
export const isPdf = (buffer) => buffer?.length > 4 && buffer.subarray(0, 5).toString("latin1") === "%PDF-";

export const isImage = (buffer) => {
	if (!buffer || buffer.length < 12) return false;
	const jpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
	const png = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
	const webp = buffer.subarray(0, 4).toString("latin1") === "RIFF" && buffer.subarray(8, 12).toString("latin1") === "WEBP";
	return jpeg || png || webp;
};
