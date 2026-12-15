#!/usr/bin/env node
/**
 * Import a wl-workspace Aphex handoff dir (handoff.json + body.md + cover PNG) via MCP.
 *
 *   LAB_NOTES_BASE=https://www.workplacelabs.io \\
 *   LAB_NOTES_MCP_API_KEY=... \\
 *   node scripts/lab-notes/import-handoff-dir.mjs /path/to/handoff-dir
 */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

import { ghostHtmlToPortableText } from './html-to-content.mjs';
import { labNotesBase, mcpCall } from './mcp-call.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const base = labNotesBase('https://www.workplacelabs.io');
const DEFAULT_AUTHOR_SLUG = 'jonathan';

const mcp = (apiKey, name, args) => mcpCall(base, apiKey, name, args);

async function ensureTag(apiKey, tagIds, slug, title) {
	if (tagIds.has(slug)) return tagIds.get(slug);
	const found = await mcp(apiKey, 'query_documents', {
		collection: 'tag',
		where: { slug: { equals: slug } },
		limit: 1
	});
	const id = found.docs?.[0]?.id;
	if (id) {
		tagIds.set(slug, id);
		return id;
	}
	const created = await mcp(apiKey, 'create_document', {
		collection: 'tag',
		data: { title: title ?? slug, slug },
		publish: true
	});
	const newId = created.document?.id ?? created.id;
	tagIds.set(slug, newId);
	return newId;
}

async function resolveAuthorId(apiKey, authorIds) {
	if (authorIds.has(DEFAULT_AUTHOR_SLUG)) return authorIds.get(DEFAULT_AUTHOR_SLUG);
	const found = await mcp(apiKey, 'query_documents', {
		collection: 'author',
		where: { slug: { equals: DEFAULT_AUTHOR_SLUG } },
		limit: 1
	});
	const id = found.docs?.[0]?.id;
	if (!id) throw new Error(`author slug ${DEFAULT_AUTHOR_SLUG} not found in Aphex`);
	authorIds.set(DEFAULT_AUTHOR_SLUG, id);
	return id;
}

async function uploadCoverFile(apiKey, coverPath, alt) {
	const buf = await readFile(coverPath);
	const ext = path.extname(coverPath);
	const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
	const form = new FormData();
	form.append('file', new Blob([buf], { type: mimeType }), `cover${ext}`);
	if (alt) form.append('alt', alt);
	const response = await fetch(`${base}/api/assets`, {
		method: 'POST',
		headers: { 'x-api-key': apiKey, origin: base },
		body: form
	});
	if (response.status !== 200) {
		throw new Error(`cover upload HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`);
	}
	const payload = JSON.parse(await response.text());
	const assetId = payload.data?.id;
	if (!assetId) throw new Error('cover upload missing asset id');
	return {
		_type: 'image',
		asset: { _type: 'reference', _ref: assetId },
		alt: alt ?? ''
	};
}

function markdownToHtml(mdPath) {
	return execFileSync('pandoc', ['-f', 'markdown', '-t', 'html', '--wrap=none', mdPath], {
		encoding: 'utf8'
	});
}

async function main() {
	const handoffDir = path.resolve(process.argv[2] ?? '');
	if (!handoffDir) throw new Error('usage: import-handoff-dir.mjs <handoff-dir>');
	const apiKey = (
		process.env.LAB_NOTES_MCP_API_KEY ??
		(process.env.LAB_NOTES_MCP_API_KEY_FILE
			? await readFile(process.env.LAB_NOTES_MCP_API_KEY_FILE, 'utf8')
			: '')
	).trim();
	if (!apiKey) throw new Error('Set LAB_NOTES_MCP_API_KEY or LAB_NOTES_MCP_API_KEY_FILE');

	const meta = JSON.parse(await readFile(path.join(handoffDir, 'handoff.json'), 'utf8'));
	const bodyMd = path.join(handoffDir, 'body.md');
	const files = await readdir(handoffDir);
	const coverFile =
		files.find((f) => f.endsWith('.webp')) ??
		files.find((f) => f.endsWith('.png')) ??
		files.find((f) => f.endsWith('.jpg') || f.endsWith('.jpeg'));
	if (!coverFile) throw new Error('no cover image (webp/png/jpg) in handoff dir');
	const coverPath = path.join(handoffDir, coverFile);

	const html = markdownToHtml(bodyMd);
	const { blocks: content, reviewFailures } = ghostHtmlToPortableText(html);

	const tagIds = new Map();
	const authorIds = new Map();
	for (const slug of meta.tags ?? []) {
		await ensureTag(apiKey, tagIds, slug, slug);
	}
	const tagRefs = (meta.tags ?? []).map((slug) => ({
		_type: 'reference',
		_ref: tagIds.get(slug)
	}));
	const authorId = await resolveAuthorId(apiKey, authorIds);
	const coverImage = await uploadCoverFile(apiKey, coverPath, meta.feature_image_alt ?? '');

	const postDate = meta.postDate;
	const sourcePublishedAt = meta.sourcePublishedAt;
	if (!postDate || !sourcePublishedAt) {
		throw new Error('handoff.json must include postDate and sourcePublishedAt');
	}

	/** @type {Record<string, unknown>} */
	const data = {
		title: meta.title,
		slug: meta.slug,
		excerpt: meta.excerpt ?? '',
		postDate,
		author: { _type: 'reference', _ref: authorId },
		tags: tagRefs,
		content,
		coverImage,
		importSource: {
			sourceSystem: 'lab-notes-handoff',
			externalId: meta.slug,
			importedAt: new Date().toISOString(),
			sourcePublishedAt
		},
		importReview: { failures: reviewFailures }
	};

	const existing = await mcp(apiKey, 'query_documents', {
		collection: 'blog_post',
		where: { slug: { equals: meta.slug } },
		limit: 1,
		perspective: 'draft'
	});
	const existingId = existing.docs?.[0]?.id;
	let id = existingId;
	if (existingId) {
		await mcp(apiKey, 'update_document', { collection: 'blog_post', id: existingId, data });
		await mcp(apiKey, 'publish_document', { collection: 'blog_post', id: existingId });
	} else {
		const created = await mcp(apiKey, 'create_document', {
			collection: 'blog_post',
			data,
			publish: true
		});
		id = created.document?.id ?? created.id;
	}

	const published = await mcp(apiKey, 'get_document', {
		collection: 'blog_post',
		id,
		perspective: 'published'
	});

	const coverAsset = published.coverImage?.asset;
	const featureImage =
		typeof coverAsset === 'object' && coverAsset?.url
			? coverAsset.url
			: typeof published.coverImage === 'string'
				? published.coverImage
				: undefined;

	console.log(
		JSON.stringify({
			ok: true,
			slug: meta.slug,
			id,
			postDate: published.postDate ?? postDate,
			sourcePublishedAt: published.importSource?.sourcePublishedAt ?? sourcePublishedAt,
			publicUrl: `${base}/insights/${meta.slug}/`,
			...(featureImage ? { feature_image: featureImage } : {})
		})
	);
}

main().catch((err) => {
	console.error(err.message ?? err);
	process.exit(1);
});