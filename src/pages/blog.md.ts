import type { APIRoute } from 'astro';

import { SITE_DESCRIPTION } from '../consts';
import {
	absoluteUrl,
	formatIsoDate,
	getPostMarkdownHref,
	markdownResponse,
} from '../utils/markdown';
import {
	formatAuthorNames,
	getCategoryLabel,
	getPostAuthors,
	getPublishedPosts,
} from '../utils/posts';

export const GET: APIRoute = async ({ site }) => {
	const posts = await getPublishedPosts();
	const lines: string[] = [
		'# Letters from BWH',
		'',
		`> ${SITE_DESCRIPTION}`,
		'',
		`Canonical: ${absoluteUrl('/blog/', site)}`,
		`RSS: ${absoluteUrl('/rss.xml', site)}`,
		`LLMs index: ${absoluteUrl('/llms.txt', site)}`,
		'',
		'## Posts',
		'',
	];

	for (const post of posts) {
		const authors = await getPostAuthors(post.data.authors);
		const url = absoluteUrl(getPostMarkdownHref(post), site);
		const date = formatIsoDate(post.data.pubDate);
		const category = getCategoryLabel(post);
		lines.push(
			`- [${post.data.title}](${url}) (${date}, ${category}, by ${formatAuthorNames(authors)}): ${post.data.description}`,
		);
	}

	lines.push('');

	return markdownResponse(lines.join('\n'), {
		canonicalUrl: absoluteUrl('/blog/', site),
	});
};
