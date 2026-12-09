import type { APIRoute } from 'astro';

import { SITE_DESCRIPTION } from '../consts';
import { HEADLINE, LEGAL_NAME } from '../data/landing';
import { absoluteUrl, markdownResponse, renderPostMarkdown } from '../utils/markdown';
import { getPublishedPosts } from '../utils/posts';

export const GET: APIRoute = async ({ site }) => {
	const posts = await getPublishedPosts();
	const renderedPosts = await Promise.all(posts.map((post) => renderPostMarkdown(post, site)));

	const header = [
		`# ${LEGAL_NAME} — Complete Blog Archive`,
		'',
		`> ${HEADLINE.title} ${SITE_DESCRIPTION}`,
		'',
		`Index: ${absoluteUrl('/llms.txt', site)}`,
		`Total posts: ${posts.length}`,
		'',
		'',
	].join('\n');

	const body = `${header}${renderedPosts.join('\n')}`;

	return markdownResponse(body, {
		contentType: 'text/plain; charset=utf-8',
	});
};
