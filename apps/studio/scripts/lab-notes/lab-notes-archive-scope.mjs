/** Match `postInLabNotesPublicArchive` in `public-blog-post-api.ts` (lab-notes tag, not people-first). */
export const LAB_NOTES_PUBLICATION_TAG_SLUG = 'lab-notes';
export const PEOPLE_FIRST_TAG_SLUG = 'people-first';

/**
 * @param {{ slug?: string; id?: string }[]} tagDocs
 */
export function slugByIdFromTagDocs(tagDocs) {
	const slugById = new Map();
	for (const doc of tagDocs ?? []) {
		if (doc.slug && doc.id) slugById.set(doc.id, doc.slug);
	}
	return slugById;
}

/**
 * @param {{ tags?: unknown[] }} post
 * @param {Map<string, string>} slugById
 */
export function postInLabNotesPublicArchive(post, slugById) {
	let hasLabNotes = false;
	let hasPeopleFirst = false;
	for (const ref of post.tags ?? []) {
		const id = typeof ref === 'string' ? ref : ref._ref;
		const slug = id ? slugById.get(id) : undefined;
		if (slug === LAB_NOTES_PUBLICATION_TAG_SLUG) hasLabNotes = true;
		if (slug === PEOPLE_FIRST_TAG_SLUG) hasPeopleFirst = true;
	}
	return hasLabNotes && !hasPeopleFirst;
}

/**
 * @param {{ coAuthors?: unknown[] }} post
 */
export function coAuthorRefIds(post) {
	return (post.coAuthors ?? [])
		.map((ref) => (typeof ref === 'string' ? ref : ref._ref))
		.filter(Boolean);
}