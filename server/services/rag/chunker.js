/**
 * Splits text into overlapping chunks for embedding.
 *
 * Markdown-aware: each chunk is prefixed with its heading path ("Doc > Section")
 * so a retrieved chunk still says what it is about. Splits on paragraphs first,
 * then sentences, then hard-wraps very long sentences. Consecutive chunks share
 * `overlap` characters so an idea cut at a boundary is still retrievable.
 */

const normalize = (s) => s.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();

const splitSentences = (paragraph) => paragraph.match(/[^.!?\n]+(?:[.!?]+|$)/g)?.map((s) => s.trim()).filter(Boolean) || [];

const hardWrap = (text, size) => {
	const out = [];
	for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
	return out;
};

/** Breaks a body of text into pieces no longer than `size`. */
const toPieces = (body, size) => {
	const pieces = [];
	for (const para of body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)) {
		if (para.length <= size) {
			pieces.push(para);
			continue;
		}
		for (const sentence of splitSentences(para)) {
			pieces.push(...(sentence.length <= size ? [sentence] : hardWrap(sentence, size)));
		}
	}
	return pieces;
};

/** Groups pieces into chunks of ~size chars with ~overlap chars carried over. */
const pack = (pieces, size, overlap) => {
	const chunks = [];
	let current = "";
	for (const piece of pieces) {
		if (current && current.length + piece.length + 1 > size) {
			chunks.push(current);
			const tail = current.slice(-overlap);
			// Start the overlap at a word boundary.
			current = overlap > 0 ? tail.slice(tail.indexOf(" ") + 1) : "";
		}
		current = current ? `${current} ${piece}` : piece;
	}
	if (current.trim()) chunks.push(current);
	return chunks;
};

/**
 * @param {string} text
 * @param {{ size?: number, overlap?: number, title?: string }} [opts]
 * @returns {{ section: string, text: string }[]}
 */
export const chunkText = (text, { size = 900, overlap = 150, title = "" } = {}) => {
	if (overlap >= size) throw new Error("overlap must be smaller than size");
	const clean = normalize(text || "");
	if (!clean) return [];

	// Split into sections by markdown headings, remembering the heading path.
	const sections = [];
	const path = [];
	let body = [];
	const flush = () => {
		const content = body.join("\n").trim();
		if (content) sections.push({ section: [title, ...path].filter(Boolean).join(" > "), content });
		body = [];
	};
	for (const line of clean.split("\n")) {
		const heading = /^(#{1,4})\s+(.*)$/.exec(line);
		if (heading) {
			flush();
			const depth = heading[1].length;
			path.length = Math.max(0, depth - 1);
			path[depth - 1] = heading[2].trim();
		} else {
			body.push(line);
		}
	}
	flush();

	return sections.flatMap(({ section, content }) =>
		pack(toPieces(content, size), size, overlap).map((chunk) => ({ section, text: chunk.trim() }))
	);
};
