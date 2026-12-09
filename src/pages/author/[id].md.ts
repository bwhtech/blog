import type { APIRoute } from 'astro';
import { getCollection, type CollectionEntry } from 'astro:content';

import {
	absoluteUrl,
	formatIsoDate,
	getPostMarkdownHref,
	markdownResponse,
} from '../../utils/markdown';
import { getAuthorRoute, getCategoryLabel, getPostsByAuthor } from '../../utils/posts';

export async function getStaticPaths() {
	const authors = await getCollection('authors');

	return authors.map((author) => ({
		params: { id: author.id },
		props: { author },
	}));
}

export const GET: APIRoute = async ({ props, site }) => {
	const { author } = props as { author: CollectionEntry<'authors'> };
	const { bio, name, role, social } = author.data;
	const posts = await getPostsByAuthor(author.id);
	const canonicalUrl = absoluteUrl(getAuthorRoute(author.id), site);

	const lines: string[] = [`# ${name}`, ''];
	if (role) lines.push(`*${role} at BWH Technologies*`, '');
	if (bio) lines.push(bio.trim(), '');
	lines.push(`Canonical: ${canonicalUrl}`, '');

	const socialLabels: Record<string, string> = {
		github: 'GitHub',
		instagram: 'Instagram',
		linkedin: 'LinkedIn',
	};

	if (social) {
		const socialEntries = Object.entries(social).filter(([, url]) => Boolean(url));
		if (socialEntries.length > 0) {
			lines.push('## Links', '');
			for (const [network, url] of socialEntries) {
				const label = socialLabels[network] ?? network;
				lines.push(`- [${label}](${url})`);
			}
			lines.push('');
		}
	}

	lines.push('## Posts', '');
	if (posts.length === 0) {
		lines.push('No published posts yet.', '');
	} else {
		for (const post of posts) {
			const url = absoluteUrl(getPostMarkdownHref(post), site);
			lines.push(
				`- [${post.data.title}](${url}) (${formatIsoDate(post.data.pubDate)}, ${getCategoryLabel(post)}): ${post.data.description}`,
			);
		}
		lines.push('');
	}

	return markdownResponse(lines.join('\n'), { canonicalUrl });
};
