import type { Config, Context } from '@netlify/edge-functions';

import {
	CONTENT_SIGNAL,
	estimateTokens,
	prefersMarkdown,
	resolveCanonicalPath,
	resolveMarkdownRedirect,
} from '../lib/negotiate.ts';

/**
 * Handles direct `.md`, `/llms.txt`, and `/llms-full.txt` requests:
 * - 301-redirects convenience aliases like `/blog/<cat>/<slug>/.md` or
 *   `/blog/<cat>/<slug>/index.md` to `/blog/<cat>/<slug>.md`.
 * - Adds `Content-Type`, `X-Markdown-Tokens`, `Content-Signal`, and canonical
 *   `Link` headers on static Markdown responses (since Netlify's `[[headers]]`
 *   glob syntax does not match arbitrary nested `*.md` paths).
 */
export default async function markdownRoutes(
	request: Request,
	context: Context,
): Promise<Response> {
	const url = new URL(request.url);
	const redirectTarget = resolveMarkdownRedirect(url.pathname);
	if (redirectTarget) {
		return Response.redirect(new URL(redirectTarget, url.origin), 301);
	}

	const response = await context.next();
	const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
	if (!response.ok || contentType.includes('text/html')) {
		return response;
	}

	const isLlmsTxt = url.pathname === '/llms.txt' || url.pathname === '/llms-full.txt';
	const headers = new Headers(response.headers);
	const canonicalPath = resolveCanonicalPath(url.pathname);

	if (isLlmsTxt) {
		headers.set(
			'content-type',
			prefersMarkdown(request.headers.get('accept'))
				? 'text/markdown; charset=utf-8'
				: 'text/plain; charset=utf-8',
		);
		headers.set('vary', 'Accept');
		headers.set('netlify-vary', 'header=Accept');
	} else {
		headers.set('content-type', 'text/markdown; charset=utf-8');
	}

	headers.set('cache-control', 'public, max-age=0, must-revalidate');
	headers.set('content-signal', CONTENT_SIGNAL);
	if (canonicalPath) {
		headers.set('link', `<${url.origin}${canonicalPath}>; rel="canonical"`);
	}

	if (request.method === 'HEAD') {
		return new Response(null, { status: response.status, headers });
	}

	const body = await response.text();
	headers.set('x-markdown-tokens', String(estimateTokens(body)));

	return new Response(body, { status: response.status, headers });
}

export const config: Config = {
	path: [
		'/*.md',
		'/blog/.md',
		'/blog/index.md',
		'/blog/*/*.md',
		'/blog/*/*/.md',
		'/blog/*/*/index.md',
		'/train-your-team/.md',
		'/train-your-team/index.md',
		'/author/*.md',
		'/author/*/.md',
		'/author/*/index.md',
		'/llms.txt',
		'/llms-full.txt',
	],
};
