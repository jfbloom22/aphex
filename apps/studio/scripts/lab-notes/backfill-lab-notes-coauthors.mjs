#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import {
	ensureNeilAuthorProfile,
	LAB_NOTES_CO_AUTHOR_SLUGS,
	LAB_NOTES_PRIMARY_AUTHOR_SLUG,
	resolveAuthorId
} from './authors.mjs';
import { labNotesBase, mcpCall } from './mcp-call.mjs';

const base = labNotesBase('https://www.workplacelabs.io');
const dryRun = process.argv.includes('--dry-run');
const mcp = (apiKey, name, args) => mcpCall(base, apiKey, name, args);

async function loadTagMap(apiKey) {
	const tags = await mcp(apiKey, 'query_documents', {
		collection: 'tag',
		limit: 200,
		perspective: 'published'
	});
	const slugById = new Map();
	for (const doc of tags.docs ?? []) {
		if (doc.slug && doc.id) slugById.set(doc.id, doc.slug);
	}
	return { slugById };
}

function postInLabNotesArchive(post, slugById) {
	let hasLabNotes = false;
	let hasPeopleFirst = false;
	for (const ref of post.tags ?? []) {
		const id = typeof ref === 'string' ? ref : ref._ref;
		const slug = id ? slugById.get(id) : undefined;
		if (slug === 'lab-notes') hasLabNotes = true;
		if (slug === 'people-first') hasPeopleFirst = true;
	}
	return hasLabNotes && !hasPeopleFirst;
}

function coAuthorRefIds(post) {
	return (post.coAuthors ?? [])
		.map((ref) => (typeof ref === 'string' ? ref : ref._ref))
		.filter(Boolean);
}

async function main() {
	const apiKey = (
		process.env.LAB_NOTES_MCP_API_KEY ??
		(process.env.LAB_NOTES_MCP_API_KEY_FILE
			? await readFile(process.env.LAB_NOTES_MCP_API_KEY_FILE, 'utf8')
			: '')
	).trim();
	if (!apiKey) throw new Error('Set LAB_NOTES_MCP_API_KEY or LAB_NOTES_MCP_API_KEY_FILE');

	const neil = await ensureNeilAuthorProfile(mcp, apiKey);
	const authorIds = new Map();
	const primaryId = await resolveAuthorId(mcp, apiKey, authorIds, LAB_NOTES_PRIMARY_AUTHOR_SLUG);
	const coIds = [];
	for (const slug of LAB_NOTES_CO_AUTHOR_SLUGS) {
		coIds.push(await resolveAuthorId(mcp, apiKey, authorIds, slug));
	}

	const { slugById } = await loadTagMap(apiKey);
	const posts = await mcp(apiKey, 'query_documents', {
		collection: 'blog_post',
		limit: 200,
		perspective: 'published'
	});

	const report = [];
	for (const post of posts.docs ?? []) {
		if (!postInLabNotesArchive(post, slugById)) continue;
		const existingCo = new Set(coAuthorRefIds(post));
		const needsNeil = !existingCo.has(neil.id);
		const authorRef = post.author?._ref ?? post.author;
		const needsPrimary = authorRef !== primaryId;
		if (!needsNeil && !needsPrimary) {
			report.push({ slug: post.slug, action: 'ok' });
			continue;
		}
		const data = {
			author: { _type: 'reference', _ref: primaryId },
			coAuthors: coIds.map((id) => ({ _type: 'reference', _ref: id }))
		};
		report.push({ slug: post.slug, action: dryRun ? 'would_update' : 'updated' });
		if (!dryRun) {
			await mcp(apiKey, 'update_document', { collection: 'blog_post', id: post.id, data });
			await mcp(apiKey, 'publish_document', { collection: 'blog_post', id: post.id });
		}
	}

	console.log(JSON.stringify({ ok: true, dryRun, posts: report }));
}

main().catch((err) => {
	console.error(err.message ?? err);
	process.exit(1);
});
