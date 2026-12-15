#!/usr/bin/env node
/**
 * Update a published author profile via MCP (role, optional userId link, avatar URL).
 * Requires LAB_NOTES_DATA_DIR/mcp-api-key.txt from provision-import-key.mjs.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { labNotesBase, mcpCall } from './mcp-call.mjs';

const base = labNotesBase('https://www.workplacelabs.io');
const dataRoot = process.env.LAB_NOTES_DATA_DIR ?? '/tmp/lab-notes-prod-import';
const authorSlug = process.env.LAB_NOTES_AUTHOR_SLUG ?? 'jonathan';
const role = process.env.LAB_NOTES_AUTHOR_ROLE ?? 'Co-Founder';
const avatarUrl =
	process.env.LAB_NOTES_AUTHOR_AVATAR_URL ?? 'https://www.workplacelabs.io/images/jonathan-square.webp';
const linkUserId = process.env.LAB_NOTES_AUTHOR_USER_ID?.trim() || '';

const mcp = (apiKey, name, args) => mcpCall(base, apiKey, name, args);

function resultText(inner) {
	return typeof inner === 'string' ? inner : JSON.stringify(inner);
}

async function main() {
	const keyFile = path.join(dataRoot, 'mcp-api-key.txt');
	const apiKey = (await readFile(keyFile, 'utf8')).trim();

	const found = await mcp(apiKey, 'query_documents', {
		collection: 'author',
		where: { slug: { equals: authorSlug } },
		limit: 1,
		perspective: 'published'
	});
	const doc = found.docs?.[0];
	const id = doc?.id;
	if (!id) throw new Error(`author slug ${authorSlug} not found`);

	const uploaded = await mcp(apiKey, 'upload_asset', {
		url: avatarUrl,
		filename: 'jonathan-square.webp',
		alt: 'Jonathan Flower'
	});
	const avatar = uploaded.imageValue;
	if (!avatar) throw new Error('upload_asset did not return imageValue');

	const data = {
		role,
		avatar
	};
	if (linkUserId) data.userId = linkUserId;

	await mcp(apiKey, 'update_document', {
		collection: 'author',
		id,
		data,
		publish: true
	});

	console.log(JSON.stringify({ ok: true, authorSlug, id, role, linkedUser: Boolean(linkUserId) }));
}

main().catch((err) => {
	console.error(err.message);
	process.exit(1);
});
