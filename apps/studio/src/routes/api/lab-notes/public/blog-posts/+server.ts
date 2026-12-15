import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { labNotesServiceEnabled } from '$lib/lab-notes-eval/config';
import {
	buildPublicBlogPostListItem,
	postInLabNotesPublicArchive
} from '$lib/lab-notes-eval/public-blog-post-api';
import { siteContext } from '$lib/server/site';
import { loadTagMap, postTags } from '$lib/blog/tags';
import { loadAuthorMap, postAuthor } from '$lib/blog/authors';

/** Published Lab Notes archive for the React site (no drafts). */
export const GET: RequestHandler = async ({ locals, url, setHeaders }) => {
	if (!labNotesServiceEnabled()) error(404, 'Not found');
	setHeaders({ 'cache-control': 'public, max-age=60, stale-while-revalidate=120' });

	const { orgId, context } = await siteContext(locals);
	const pubCtx = { ...context, perspective: 'published' as const };
	const localAPI = locals.aphexCMS.localAPI;
	const assetService = locals.aphexCMS.assetService;

	const [tagMap, authorMap] = await Promise.all([
		loadTagMap(localAPI, pubCtx),
		loadAuthorMap(localAPI, pubCtx, assetService, orgId)
	]);
	const result = await localAPI.collections.blog_post.find(pubCtx, {
		limit: 200
	});

	let posts = result.docs.filter((post) => postInLabNotesPublicArchive(post, tagMap));
	posts.sort((a, b) => (b.postDate ?? '').localeCompare(a.postDate ?? ''));

	await assetService.injectAssetUrls(orgId, ...posts);

	const mediaOrigin = url.origin;
	const items = posts.map((post) => {
		const coAuthors = (post.coAuthors ?? [])
			.map((ref) => authorMap[ref._ref])
			.filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
		return buildPublicBlogPostListItem(
			post,
			postTags(post.tags, tagMap),
			postAuthor(post.author, authorMap),
			coAuthors,
			mediaOrigin
		);
	});

	return json({ success: true, data: items });
};
