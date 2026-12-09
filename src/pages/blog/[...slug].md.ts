import type { APIRoute } from 'astro';
import type { CollectionEntry } from 'astro:content';

import { absoluteUrl, markdownResponse, renderPostMarkdown } from '../../utils/markdown';
import { getPostHref, getPostRoute, getPublishedPosts } from '../../utils/posts';

export async function getStaticPaths() {
	const posts = await getPublishedPosts();

	return posts.map((post) => ({
		params: { slug: getPostRoute(post) },
		props: { post },
	}));
}

export const GET: APIRoute = async ({ props, site }) => {
	const { post } = props as { post: CollectionEntry<'blog'> };
	const markdown = await renderPostMarkdown(post, site);

	return markdownResponse(markdown, {
		canonicalUrl: absoluteUrl(getPostHref(post), site),
	});
};
