import type { CollectionEntry } from 'astro:content';

import {
	formatAuthorNames,
	getCategoryLabel,
	getPostAuthors,
	getPostHref,
	getPostRoute,
} from './posts';

export const DEFAULT_SITE = 'https://bwh.tech';

export const CONTENT_SIGNAL = 'ai-train=yes, search=yes, ai-input=yes';

/** The Markdown counterpart of a post page: `/blog/<category>/<slug>.md`. */
export function getPostMarkdownHref(post: CollectionEntry<'blog'>): string {
	return `/blog/${getPostRoute(post)}.md`;
}

/** The Markdown counterpart of an author page: `/author/<id>.md`. */
export function getAuthorMarkdownHref(authorId: string): string {
	return `/author/${authorId}.md`;
}

/** Resolves a site-relative path against the site origin. */
export function absoluteUrl(path: string, site?: URL | string): string {
	const base = site ? String(site) : DEFAULT_SITE;
	return new URL(path, base).toString();
}

/** Formats a Date as `YYYY-MM-DD` in UTC. */
export function formatIsoDate(date: Date): string {
	return date.toISOString().slice(0, 10);
}

/**
 * Rough token estimate (~4 chars/token) used for the `X-Markdown-Tokens`
 * header, matching the convention popularized by Cloudflare and Netlify.
 */
export function estimateTokens(markdown: string): number {
	return Math.ceil(markdown.length / 4);
}

/** Builds a Response with standard Markdown-for-Agents headers. */
export function markdownResponse(
	body: string,
	options: { contentType?: string; canonicalUrl?: string } = {},
): Response {
	const headers: Record<string, string> = {
		'Content-Type': options.contentType ?? 'text/markdown; charset=utf-8',
		'X-Markdown-Tokens': String(estimateTokens(body)),
		'Content-Signal': CONTENT_SIGNAL,
	};

	if (options.canonicalUrl) {
		headers.Link = `<${options.canonicalUrl}>; rel="canonical"`;
	}

	return new Response(body, { status: 200, headers });
}

function escapeYaml(value: string): string {
	return JSON.stringify(value);
}

/**
 * Splits a Markdown document into alternating prose and fenced-code chunks so
 * cleanup passes never alter code examples.
 */
function splitByFencedCode(source: string): Array<{ code: boolean; text: string }> {
	const chunks: Array<{ code: boolean; text: string }> = [];
	const fencePattern = /^([ \t]*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*\2[ \t]*$/gm;
	let lastIndex = 0;

	for (const match of source.matchAll(fencePattern)) {
		const index = match.index ?? 0;
		if (index > lastIndex) {
			chunks.push({ code: false, text: source.slice(lastIndex, index) });
		}
		chunks.push({ code: true, text: match[0] });
		lastIndex = index + match[0].length;
	}

	if (lastIndex < source.length) {
		chunks.push({ code: false, text: source.slice(lastIndex) });
	}

	return chunks;
}

function extractAttr(tag: string, name: string): string | undefined {
	const match = tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'));
	return match?.[1] ?? match?.[2];
}

function cleanProseChunk(chunk: string, canonicalUrl: string, siteOrigin: string): string {
	let text = chunk;

	// Strip top-level MDX imports (e.g. `import NewsletterForm from '...';`).
	text = text.replace(/^[ \t]*import\s+[^\n;]+;?[ \t]*\n?/gm, '');

	// Replace embedded NewsletterForm lead-magnet islands with a clean Markdown callout.
	text = text.replace(/^[ \t]*<NewsletterForm\b[\s\S]*?\/>/gm, (tag) => {
		const heading = extractAttr(tag, 'heading');
		const label = heading ? `**${heading}** — ` : '';
		return `> ${label}Sign up on the web page: ${canonicalUrl}`;
	});

	// Convert <Gallery> blocks into plain Markdown bullet lists of their image captions.
	text = text.replace(
		/^[ \t]*<Gallery\b([^>]*)>([\s\S]*?)<\/Gallery>/gm,
		(_match, attrs: string, inner: string) => {
			const label = extractAttr(attrs, 'label');
			const images = [...inner.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)]
				.map((m) => {
					const alt = m[1].trim();
					const src = m[2].trim();
					if (/^(https?:\/\/|\/)/.test(src)) {
						const resolved = src.startsWith('/') ? `${siteOrigin}${src}` : src;
						return `- ![${alt}](${resolved})`;
					}
					return alt ? `- *[Image: ${alt}]*` : '';
				})
				.filter(Boolean);

			if (images.length === 0) return '';
			const heading = label ? `**Gallery: ${label}**\n\n` : '';
			return `${heading}${images.join('\n')}`;
		},
	);

	// Convert YouTube iframes into standard Markdown watch links.
	text = text.replace(/^[ \t]*<iframe\b[^>]*>[\s\S]*?<\/iframe>/gim, (tag) => {
		const src = extractAttr(tag, 'src');
		if (!src) return '';
		const yt = src.match(/youtube\.com\/embed\/([A-Za-z0-9_-]+)/);
		if (yt) return `[YouTube video](https://www.youtube.com/watch?v=${yt[1]})`;
		const title = extractAttr(tag, 'title') || 'Embedded media';
		return `[${title}](${src})`;
	});

	// Convert HTML <video> elements to Markdown links.
	text = text.replace(/^[ \t]*<video\b[^>]*>[\s\S]*?<\/video>/gim, (tag) => {
		const src = extractAttr(tag, 'src');
		if (!src) return '';
		const resolved = src.startsWith('/') ? `${siteOrigin}${src}` : src;
		const title = extractAttr(tag, 'title') || 'Video';
		return `[${title}](${resolved})`;
	});

	// Convert raw <img> tags to Markdown images (or caption text if relative).
	text = text.replace(/^[ \t]*<img\b[^>]*\/?>/gim, (tag) => {
		const src = extractAttr(tag, 'src')?.trim();
		const alt = extractAttr(tag, 'alt')?.trim() ?? '';
		if (!src) return '';
		if (/^(https?:\/\/|\/)/.test(src)) {
			const resolved = src.startsWith('/') ? `${siteOrigin}${src}` : src;
			return `![${alt}](${resolved})`;
		}
		return alt ? `*[Image: ${alt}]*` : '';
	});

	// Unwrap <figure> blocks and turn <figcaption> into italic captions.
	text = text.replace(/^[ \t]*<\/?figure\b[^>]*>[ \t]*$/gim, '');
	text = text.replace(/<\/?figure\b[^>]*>/gi, '');
	text = text.replace(/^[ \t]*<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/gim, (_match, caption: string) => {
		const clean = caption.trim();
		return clean ? `*${clean}*` : '';
	});
	text = text.replace(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/gi, (_match, caption: string) => {
		const clean = caption.trim();
		return clean ? `*${clean}*` : '';
	});

	// Unwrap layout-only <div> wrappers.
	text = text.replace(/^[ \t]*<\/?div\b[^>]*>[ \t]*$/gim, '');
	text = text.replace(/<\/?div\b[^>]*>/gi, '');

	// Convert HTML strikethrough to GFM strikethrough.
	text = text.replace(/<(?:s|strike)>([\s\S]*?)<\/(?:s|strike)>/gi, '~~$1~~');

	// Normalize Markdown images: absolutize site-relative `/media/...` URLs and
	// replace Astro-local relative paths (which only exist in src/, not at the
	// rendered URL) with their alt text so agents never hit 404 image links.
	text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_match, alt: string, src: string) => {
		const trimmedAlt = alt.trim();
		if (src.startsWith('http://') || src.startsWith('https://')) {
			return `![${trimmedAlt}](${src})`;
		}
		if (src.startsWith('/')) {
			return `![${trimmedAlt}](${siteOrigin}${src})`;
		}
		return trimmedAlt ? `*[Image: ${trimmedAlt}]*` : '';
	});

	// Absolutize site-relative Markdown links (`[label](/blog/...)`).
	text = text.replace(/(?<!!)\[([^\]]+)\]\((\/(?!\/)[^)\s]+)\)/g, (_match, label: string, href: string) => {
		return `[${label}](${siteOrigin}${href})`;
	});

	return text;
}

/**
 * Turns a blog post's raw Markdown/MDX body into clean, self-contained Markdown
 * suitable for LLM agents while leaving fenced code blocks untouched.
 */
export function cleanMarkdownBody(body: string, canonicalUrl: string, site?: URL | string): string {
	const siteOrigin = new URL(site ? String(site) : DEFAULT_SITE).origin;
	const cleaned = splitByFencedCode(body)
		.map((chunk) => (chunk.code ? chunk.text : cleanProseChunk(chunk.text, canonicalUrl, siteOrigin)))
		.join('');

	return cleaned.replace(/\n{3,}/g, '\n\n').trim();
}

/** Renders a published blog post as a standalone Markdown document with frontmatter. */
export async function renderPostMarkdown(
	post: CollectionEntry<'blog'>,
	site?: URL | string,
): Promise<string> {
	const authors = await getPostAuthors(post.data.authors);
	const authorNames = authors.map((a) => a.data.name);
	const byline = formatAuthorNames(authors);
	const category = getCategoryLabel(post);
	const canonicalUrl = absoluteUrl(getPostHref(post), site);
	const published = formatIsoDate(post.data.pubDate);
	const updated = post.data.updatedDate ? formatIsoDate(post.data.updatedDate) : undefined;

	const frontmatterLines = [
		'---',
		`title: ${escapeYaml(post.data.title)}`,
		`description: ${escapeYaml(post.data.description)}`,
		`url: ${escapeYaml(canonicalUrl)}`,
		`category: ${escapeYaml(category)}`,
		'authors:',
		...authorNames.map((name) => `  - ${escapeYaml(name)}`),
		`published: ${escapeYaml(published)}`,
		...(updated ? [`updated: ${escapeYaml(updated)}`] : []),
		'tags:',
		...post.data.tags.map((tag) => `  - ${escapeYaml(tag)}`),
		'---',
	];

	const metaParts = [
		`By ${byline}`,
		`Published ${published}`,
		...(updated ? [`Updated ${updated}`] : []),
		`Category: ${category}`,
	];

	const body = cleanMarkdownBody(post.body ?? '', canonicalUrl, site);

	return [
		frontmatterLines.join('\n'),
		'',
		`# ${post.data.title}`,
		'',
		`> ${post.data.description}`,
		'',
		`*${metaParts.join(' · ')}*`,
		'',
		body,
		'',
	].join('\n');
}
