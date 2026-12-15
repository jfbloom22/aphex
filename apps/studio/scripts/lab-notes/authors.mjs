/** Lab Notes dual-byline defaults (Jonathan primary, Neil co-author). */
export const LAB_NOTES_PRIMARY_AUTHOR_SLUG = 'jonathan';

export const LAB_NOTES_CO_AUTHOR_SLUGS = ['neil'];

/** @type {Record<string, { name: string; slug?: string; role?: string; avatarUrl?: string; avatarFilename?: string; avatarAlt?: string }>} */
export const LAB_NOTES_AUTHOR_PROFILES = {
	jonathan: {
		name: 'Jonathan Flower',
		slug: 'jonathan',
		role: 'Co-Founder',
		avatarUrl: 'https://www.workplacelabs.io/images/jonathan-square.webp',
		avatarFilename: 'jonathan-square.webp',
		avatarAlt: 'Jonathan Flower'
	},
	neil: {
		name: 'Neil Morelli, PhD',
		slug: 'neil',
		role: 'Co-Founder',
		avatarUrl: 'https://www.workplacelabs.io/images/neil.webp',
		avatarFilename: 'neil.webp',
		avatarAlt: 'Neil Morelli'
	}
};

export async function ensureAuthor(mcp, apiKey, authorIds, name, slug) {
	if (authorIds.has(slug)) return authorIds.get(slug);
	const found = await mcp(apiKey, 'query_documents', {
		collection: 'author',
		where: { slug: { equals: slug } },
		limit: 1,
		perspective: 'published'
	});
	const id = found.docs?.[0]?.id;
	if (id) {
		authorIds.set(slug, id);
		return id;
	}
	const created = await mcp(apiKey, 'create_document', {
		collection: 'author',
		data: { name, slug, bio: '' },
		publish: true
	});
	const newId = created.document?.id ?? created.id;
	authorIds.set(slug, newId);
	return newId;
}

export async function resolveAuthorId(mcp, apiKey, authorIds, slug) {
	const profile = LAB_NOTES_AUTHOR_PROFILES[slug];
	const name = profile?.name ?? slug;
	return ensureAuthor(mcp, apiKey, authorIds, name, slug);
}

export async function resolveLabNotesAuthorRefs(mcp, apiKey, authorIds, overrides = {}) {
	const primarySlug = overrides.authorSlug ?? LAB_NOTES_PRIMARY_AUTHOR_SLUG;
	const coSlugs = overrides.coAuthorSlugs ?? LAB_NOTES_CO_AUTHOR_SLUGS;
	const primaryId = await resolveAuthorId(mcp, apiKey, authorIds, primarySlug);
	const coAuthorIds = [];
	for (const slug of coSlugs) {
		if (slug === primarySlug) continue;
		coAuthorIds.push(await resolveAuthorId(mcp, apiKey, authorIds, slug));
	}
	return { primaryId, coAuthorIds };
}

/**
 * @param {string} primaryId
 * @param {string[]} coAuthorIds
 */
export function blogPostAuthorFields(primaryId, coAuthorIds) {
	return {
		author: { _type: 'reference', _ref: primaryId },
		...(coAuthorIds.length
			? { coAuthors: coAuthorIds.map((id) => ({ _type: 'reference', _ref: id })) }
			: {})
	};
}

/**
 * @param {(apiKey: string, name: string, args: Record<string, unknown>) => Promise<unknown>} mcp
 * @param {string} apiKey
 */
export async function resolveDefaultLabNotesAuthorIds(mcp, apiKey) {
	const authorIds = new Map();
	const primaryId = await resolveAuthorId(mcp, apiKey, authorIds, LAB_NOTES_PRIMARY_AUTHOR_SLUG);
	const coAuthorIds = [];
	for (const slug of LAB_NOTES_CO_AUTHOR_SLUGS) {
		coAuthorIds.push(await resolveAuthorId(mcp, apiKey, authorIds, slug));
	}
	return { primaryId, coAuthorIds };
}

/**
 * @param {(apiKey: string, name: string, args: Record<string, unknown>) => Promise<unknown>} mcp
 * @param {string} apiKey
 * @param {string} slug
 * @param {{ extraData?: Record<string, unknown> }} [options]
 */
export async function patchAuthorProfileFromCatalog(mcp, apiKey, slug, options = {}) {
	const profile = LAB_NOTES_AUTHOR_PROFILES[slug];
	if (!profile?.avatarUrl) {
		throw new Error(`no avatar profile configured for author slug ${slug}`);
	}
	const authorIds = new Map();
	const id = await resolveAuthorId(mcp, apiKey, authorIds, slug);
	const uploaded = await mcp(apiKey, 'upload_asset', {
		url: profile.avatarUrl,
		filename: profile.avatarFilename ?? `${slug}.webp`,
		alt: profile.avatarAlt ?? profile.name
	});
	const avatar = uploaded.imageValue;
	if (!avatar) throw new Error('upload_asset did not return imageValue');
	await mcp(apiKey, 'update_document', {
		collection: 'author',
		id,
		data: {
			name: profile.name,
			role: profile.role ?? '',
			avatar,
			...(options.extraData ?? {})
		},
		publish: true
	});
	return { authorSlug: slug, id };
}

export async function ensureNeilAuthorProfile(mcp, apiKey) {
	return patchAuthorProfileFromCatalog(mcp, apiKey, 'neil');
}
