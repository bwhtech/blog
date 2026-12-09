import type { Config, Context } from '@netlify/edge-functions';

import {
	CONTENT_SIGNAL,
	estimateTokens,
	prefersMarkdown,
	resolveCanonicalPath,
	resolveMarkdownPath,
} from '../lib/negotiate.ts';

/**
 * Serves the pre-built `.md` counterpart of a page when a client requests
 * `Accept: text/markdown` on the canonical HTML URL.
 *
 * Scoped with `header: { accept: 'text/markdown' }` so normal browser traffic
 * never invokes this edge function.
 */
export default async function markdownNegotiation(
	request: Request,
	context: Context,
): Promise<Response> {
	if (request.method !== 'GET' && request.method !== 'HEAD') {
		return context.next();
	}

	if (!prefersMarkdown(request.headers.get('accept'))) {
		return context.next();
	}

	const url = new URL(request.url);
	const mdPath = resolveMarkdownPath(url.pathname);
	if (!mdPath) {
		return context.next();
	}

	// Fetch the static `.md` file with `Accept: text/plain` so this edge
	// function cannot be re-entered recursively.
	const mdUrl = new URL(mdPath, url.origin);
	const upstream = await fetch(mdUrl, {
		method: 'GET',
		headers: { accept: 'text/plain' },
	});

	const upstreamType = (upstream.headers.get('content-type') ?? '').toLowerCase();
	if (!upstream.ok || upstreamType.includes('text/html')) {
		return context.next();
	}

	const body = await upstream.text();
	const canonicalPath = resolveCanonicalPath(mdPath);
	const headers = new Headers();

	headers.set('content-type', 'text/markdown; charset=utf-8');
	headers.set('cache-control', 'public, max-age=0, must-revalidate');
	headers.set('vary', 'Accept');
	headers.set('netlify-vary', 'header=Accept');
	headers.set('x-markdown-tokens', String(estimateTokens(body)));
	headers.set('content-signal', CONTENT_SIGNAL);
	if (canonicalPath) {
		headers.set('link', `<${url.origin}${canonicalPath}>; rel="canonical"`);
	}

	return new Response(request.method === 'HEAD' ? null : body, {
		status: 200,
		headers,
	});
}

export const config: Config = {
	path: ['/', '/blog', '/blog/*', '/train-your-team', '/train-your-team/', '/author/*'],
	excludedPath: [
		'/*.md',
		'/blog/*.md',
		'/blog/*/*.md',
		'/author/*.md',
		'/_astro/*',
		'/media/*',
		'/og/*',
		'/rss.xml',
		'/llms.txt',
		'/llms-full.txt',
	],
	header: {
		accept: 'text/markdown',
	},
};
