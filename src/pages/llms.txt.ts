import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

import { CATEGORIES, SITE_DESCRIPTION } from '../consts';
import { HEADLINE, LEGAL_NAME, OPEN_SOURCE, YOUTUBE } from '../data/landing';
import {
	absoluteUrl,
	formatIsoDate,
	getAuthorMarkdownHref,
	getPostMarkdownHref,
	markdownResponse,
} from '../utils/markdown';
import { getCategorySlug, getPublishedPosts } from '../utils/posts';

export const GET: APIRoute = async ({ site }) => {
	const [posts, authors] = await Promise.all([getPublishedPosts(), getCollection('authors')]);

	const lines: string[] = [
		`# ${LEGAL_NAME}`,
		'',
		`> ${HEADLINE.title} ${HEADLINE.lede} ${SITE_DESCRIPTION}`,
		'',
		'Every page and blog post on this site is available as Markdown. Append `.md` to a page URL (for example `/blog/engineering/building-commera-plugin-system.md`) or send `Accept: text/markdown` to the canonical HTML URL.',
		'',
		'## Pages',
		'',
		`- [Home](${absoluteUrl('/index.md', site)}): About BWH Technologies, open-source systems, partners, CS17, and FAQ.`,
		`- [Blog Index](${absoluteUrl('/blog.md', site)}): Chronological index of all published writing from BWH.`,
		`- [Train Your Team](${absoluteUrl('/train-your-team.md', site)}): Hands-on Frappeverse training tracks, Frappeverse One Shot, and trainers.`,
		`- [Full Blog Archive](${absoluteUrl('/llms-full.txt', site)}): Single-file Markdown concatenation of every published blog post.`,
		`- [RSS Feed](${absoluteUrl('/rss.xml', site)}): Standard RSS feed of published posts.`,
		'',
		'## Blog Posts',
		'',
	];

	for (const post of posts) {
		const url = absoluteUrl(getPostMarkdownHref(post), site);
		const category = CATEGORIES[getCategorySlug(post)];
		const date = formatIsoDate(post.data.pubDate);
		lines.push(`- [${post.data.title}](${url}) (${category}, ${date}): ${post.data.description}`);
	}

	lines.push('', '## Authors', '');
	for (const author of authors) {
		const url = absoluteUrl(getAuthorMarkdownHref(author.id), site);
		const details = [author.data.role, author.data.bio?.split(/\n\s*\n/)[0]?.trim()]
			.filter(Boolean)
			.join(' — ');
		lines.push(`- [${author.data.name}](${url})${details ? `: ${details}` : ''}`);
	}

	lines.push(
		'',
		'## Optional',
		'',
		`- [GitHub (${OPEN_SOURCE.repos} repos)](${OPEN_SOURCE.href}): Open-source projects including ${OPEN_SOURCE.highlights.join(', ')}.`,
		'- [Commera](https://commera.app): Open-source eCommerce platform built on ERPNext by BWH.',
		'- [CS17](https://cs17.org): 18-month residential school of programming in Jagdalpur.',
		'- [BWH School](https://school.bwh.tech/lms): Courses and batches on Frappe Framework and ERPNext.',
		`- [YouTube (@BuildWithHussain)](${YOUTUBE.href}): Video tutorials and livestreams on Frappe and ERPNext.`,
		`- [Book a Call](${absoluteUrl('/meet', site)}): Schedule a conversation with the BWH team.`,
		'',
	);

	return markdownResponse(lines.join('\n'), {
		contentType: 'text/plain; charset=utf-8',
	});
};
