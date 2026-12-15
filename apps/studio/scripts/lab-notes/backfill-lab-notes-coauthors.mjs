#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import {
	blogPostAuthorFields,
	ensureNeilAuthorProfile,
	resolveDefaultLabNotesAuthorIds
} from './authors.mjs';
import {
	coAuthorRefIds,
	postInLabNotesPublicArchive,
	slugByIdFromTagDocs
} from './lab-notes-archive-scope.mjs';
import { labNotesBase, mcpCall } from './mcp-call.mjs';

const base = labNotesBase('https://www.workplacelabs.io');
const dryRun = process.argv.includes('--dry-run');
const mcp = (apiKey, name, args) => mcpCall(base, apiKey, name, args);

async function main() {
	const apiKey = (
		process.env.LAB_NOTES_MCP_API_KEY ??
		(process.env.LAB_NOTES_MCP_API_KEY_FILE
			? await readFile(process.env.LAB_NOTES_MCP_API_KEY_FILE, 'utf8')
			: '')
	).trim();
	if (!apiKey) throw new Error('Set LAB_NOTES_MCP_API_KEY or LAB_NOTES_MCP_API_KEY_FILE');

	const neil = await ensureNeilAuthorProfile(mcp, apiKey);
	const { primaryId, coAuthorIds } = await resolveDefaultLabNotesAuthorIds(mcp, apiKey);

	const tags = await mcp(apiKey, 'query_documents', {
		collection: 'tag',
		limit: 200,
		perspective: 'published'
	});
	const slugById = slugByIdFromTagDocs(tags.docs);

	const posts = await mcp(apiKey, 'query_documents', {
		collection: 'blog_post',
		limit: 200,
		perspective: 'published'
	});

	const authorPatch = blogPostAuthorFields(primaryId, coAuthorIds);
	const report = [];
	for (const post of posts.docs ?? []) {
		if (!postInLabNotesPublicArchive(post, slugById)) continue;
		const existingCo = new Set(coAuthorRefIds(post));
		const needsNeil = !existingCo.has(neil.id);
		const authorRef = post.author?._ref ?? post.author;
		const needsPrimary = authorRef !== primaryId;
		if (!needsNeil && !needsPrimary) {
			report.push({ slug: post.slug, action: 'ok' });
			continue;
		}
		report.push({ slug: post.slug, action: dryRun ? 'would_update' : 'updated' });
		if (!dryRun) {
			await mcp(apiKey, 'update_document', { collection: 'blog_post', id: post.id, data: authorPatch });
			await mcp(apiKey, 'publish_document', { collection: 'blog_post', id: post.id });
		}
	}

	console.log(JSON.stringify({ ok: true, dryRun, posts: report }));
}

main().catch((err) => {
	console.error(err.message ?? err);
	process.exit(1);
});
