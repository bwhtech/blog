export const CONTENT_SIGNAL = 'ai-train=yes, search=yes, ai-input=yes';

/** Rough token estimate (~4 chars/token) for the `X-Markdown-Tokens` header. */
export function estimateTokens(text: string): number {
	return Math.ceil(text.length / 4);
}

/**
 * RFC 9110 Accept-header negotiation for `text/markdown`.
 *
 * Returns true only when the client explicitly asks for `text/markdown` with a
 * positive quality factor at least as high as `text/html` (and
 * `application/xhtml+xml`). Wildcard media ranges intentionally stay on HTML
 * so default browser and curl traffic is unaffected.
 */
export function prefersMarkdown(acceptHeader: string | null | undefined): boolean {
	if (!acceptHeader) return false;

	let qMarkdown = -1;
	let qHtml = -1;

	for (const rawRange of acceptHeader.split(',')) {
		const parts = rawRange
			.split(';')
			.map((part) => part.trim())
			.filter(Boolean);
		if (parts.length === 0) continue;

		const mediaType = parts[0].toLowerCase();
		if (
			mediaType !== 'text/markdown' &&
			mediaType !== 'text/html' &&
			mediaType !== 'application/xhtml+xml'
		) {
			continue;
		}

		let q = 1;
		let invalid = false;
		for (let i = 1; i < parts.length; i++) {
			const [key, value] = parts[i].split('=').map((s) => s.trim());
			if (key.toLowerCase() === 'q') {
				const parsed = Number(value);
				if (value === undefined || value === '' || Number.isNaN(parsed) || parsed < 0 || parsed > 1) {
					invalid = true;
					break;
				}
				q = parsed;
			}
		}

		if (invalid) continue;

		if (mediaType === 'text/markdown') {
			qMarkdown = Math.max(qMarkdown, q);
		} else {
			qHtml = Math.max(qHtml, q);
		}
	}

	return qMarkdown > 0 && (qHtml < 0 || qMarkdown >= qHtml);
}

/**
 * Maps a canonical HTML pathname to its pre-built static `.md` counterpart,
 * or returns null if the path has no Markdown version.
 */
export function resolveMarkdownPath(pathname: string): string | null {
	if (pathname === '/') return '/index.md';

	const trimmed = pathname.replace(/\/+$/, '');
	if (trimmed === '/blog') return '/blog.md';
	if (trimmed === '/train-your-team') return '/train-your-team.md';

	if (/^\/blog\/[^/]+\/[^/]+$/.test(trimmed) && !trimmed.includes('.')) {
		return `${trimmed}.md`;
	}

	if (/^\/author\/[^/]+$/.test(trimmed) && !trimmed.includes('.')) {
		return `${trimmed}.md`;
	}

	return null;
}

/**
 * Maps a `.md` pathname back to its canonical HTML pathname, used to emit a
 * `Link: <...>; rel="canonical"` header on Markdown responses.
 */
export function resolveCanonicalPath(mdPathname: string): string | null {
	if (mdPathname === '/index.md') return '/';
	if (mdPathname === '/blog.md') return '/blog/';
	if (mdPathname === '/train-your-team.md') return '/train-your-team/';

	if (/^\/blog\/[^/]+\/[^/]+\.md$/.test(mdPathname)) {
		return `${mdPathname.slice(0, -3)}/`;
	}

	if (/^\/author\/[^/]+\.md$/.test(mdPathname)) {
		return `${mdPathname.slice(0, -3)}/`;
	}

	return null;
}

/**
 * Normalizes trailing-slash `.md` typos (e.g. `/blog/cat/slug/.md` or
 * `/blog/cat/slug/index.md`) to the canonical `.md` URL (`/blog/cat/slug.md`).
 */
export function resolveMarkdownRedirect(pathname: string): string | null {
	if (pathname === '/blog/.md' || pathname === '/blog/index.md') {
		return '/blog.md';
	}

	if (pathname === '/train-your-team/.md' || pathname === '/train-your-team/index.md') {
		return '/train-your-team.md';
	}

	const blogMatch = pathname.match(/^(\/blog\/[^/]+\/[^/]+)\/(?:\.md|index\.md)$/);
	if (blogMatch) {
		return `${blogMatch[1]}.md`;
	}

	const authorMatch = pathname.match(/^(\/author\/[^/]+)\/(?:\.md|index\.md)$/);
	if (authorMatch) {
		return `${authorMatch[1]}.md`;
	}

	return null;
}
