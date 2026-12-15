#!/usr/bin/env node
/**
 * Update a published author profile via MCP (role, optional userId link, avatar URL).
 * Requires LAB_NOTES_DATA_DIR/mcp-api-key.txt from provision-import-key.mjs.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { LAB_NOTES_PRIMARY_AUTHOR_SLUG, patchAuthorProfileFromCatalog } from './authors.mjs';
import { labNotesBase, mcpCall } from './mcp-call.mjs';

const base = labNotesBase('https://www.workplacelabs.io');
const dataRoot = process.env.LAB_NOTES_DATA_DIR ?? '/tmp/lab-notes-prod-import';
const authorSlug = process.env.LAB_NOTES_AUTHOR_SLUG ?? LAB_NOTES_PRIMARY_AUTHOR_SLUG;
const linkUserId = process.env.LAB_NOTES_AUTHOR_USER_ID?.trim() || '';

const mcp = (apiKey, name, args) => mcpCall(base, apiKey, name, args);

async function main() {
	const keyFile = path.join(dataRoot, 'mcp-api-key.txt');
	const apiKey = (await readFile(keyFile, 'utf8')).trim();

	const { id } = await patchAuthorProfileFromCatalog(mcp, apiKey, authorSlug, {
		extraData: linkUserId ? { userId: linkUserId } : {}
	});

	console.log(JSON.stringify({ ok: true, authorSlug, id, linkedUser: Boolean(linkUserId) }));
}

main().catch((err) => {
	console.error(err.message);
	process.exit(1);
});