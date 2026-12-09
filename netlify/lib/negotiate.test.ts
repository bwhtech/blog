import assert from 'node:assert/strict';
import test from 'node:test';

import markdownNegotiation from '../edge-functions/markdown-negotiation.ts';
import markdownRoutes from '../edge-functions/markdown-routes.ts';
import {
	CONTENT_SIGNAL,
	estimateTokens,
	prefersMarkdown,
	resolveCanonicalPath,
	resolveMarkdownPath,
	resolveMarkdownRedirect,
} from './negotiate.ts';

test('prefersMarkdown follows RFC 9110 quality negotiation', () => {
	assert.equal(prefersMarkdown('text/markdown'), true);
	assert.equal(prefersMarkdown('text/markdown; charset=utf-8'), true);
	assert.equal(prefersMarkdown('text/markdown, text/html;q=0.9, */*;q=0.8'), true);
	assert.equal(prefersMarkdown('text/markdown;q=0.8, text/html;q=0.8'), true);
	assert.equal(prefersMarkdown('text/html;q=0.5, text/markdown;q=0.9'), true);

	assert.equal(prefersMarkdown('text/html, text/markdown;q=0.5'), false);
	assert.equal(prefersMarkdown('text/markdown;q=0, text/html;q=0.5'), false);
	assert.equal(prefersMarkdown('text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'), false);
	assert.equal(prefersMarkdown('*/*'), false);
	assert.equal(prefersMarkdown('text/*'), false);
	assert.equal(prefersMarkdown(null), false);
	assert.equal(prefersMarkdown(''), false);
});

test('resolveMarkdownPath maps canonical routes to static .md files', () => {
	assert.equal(resolveMarkdownPath('/'), '/index.md');
	assert.equal(resolveMarkdownPath('/blog'), '/blog.md');
	assert.equal(resolveMarkdownPath('/blog/'), '/blog.md');
	assert.equal(resolveMarkdownPath('/train-your-team'), '/train-your-team.md');
	assert.equal(resolveMarkdownPath('/train-your-team/'), '/train-your-team.md');
	assert.equal(
		resolveMarkdownPath('/blog/engineering/building-commera-plugin-system/'),
		'/blog/engineering/building-commera-plugin-system.md',
	);
	assert.equal(
		resolveMarkdownPath('/blog/engineering/building-commera-plugin-system'),
		'/blog/engineering/building-commera-plugin-system.md',
	);
	assert.equal(resolveMarkdownPath('/author/hussain-nagaria/'), '/author/hussain-nagaria.md');

	assert.equal(resolveMarkdownPath('/blog/legacy-slug/'), null);
	assert.equal(resolveMarkdownPath('/blog/engineering/building-commera-plugin-system.md'), null);
	assert.equal(resolveMarkdownPath('/llms.txt'), null);
	assert.equal(resolveMarkdownPath('/lab/'), null);
});

test('resolveCanonicalPath maps .md routes back to canonical HTML paths', () => {
	assert.equal(resolveCanonicalPath('/index.md'), '/');
	assert.equal(resolveCanonicalPath('/blog.md'), '/blog/');
	assert.equal(resolveCanonicalPath('/train-your-team.md'), '/train-your-team/');
	assert.equal(
		resolveCanonicalPath('/blog/stories/a-day-at-iit-bombay.md'),
		'/blog/stories/a-day-at-iit-bombay/',
	);
	assert.equal(resolveCanonicalPath('/author/hussain-nagaria.md'), '/author/hussain-nagaria/');
	assert.equal(resolveCanonicalPath('/llms.txt'), null);
});

test('resolveMarkdownRedirect normalizes trailing-slash .md and index.md aliases', () => {
	assert.equal(resolveMarkdownRedirect('/blog/.md'), '/blog.md');
	assert.equal(resolveMarkdownRedirect('/blog/index.md'), '/blog.md');
	assert.equal(resolveMarkdownRedirect('/train-your-team/.md'), '/train-your-team.md');
	assert.equal(resolveMarkdownRedirect('/train-your-team/index.md'), '/train-your-team.md');
	assert.equal(
		resolveMarkdownRedirect('/blog/stories/a-day-at-iit-bombay/.md'),
		'/blog/stories/a-day-at-iit-bombay.md',
	);
	assert.equal(
		resolveMarkdownRedirect('/blog/stories/a-day-at-iit-bombay/index.md'),
		'/blog/stories/a-day-at-iit-bombay.md',
	);
	assert.equal(resolveMarkdownRedirect('/author/hussain-nagaria/.md'), '/author/hussain-nagaria.md');
	assert.equal(resolveMarkdownRedirect('/blog/stories/a-day-at-iit-bombay.md'), null);
});

test('markdown-negotiation serves markdown with required headers and falls back cleanly', async (t) => {
	const originalFetch = globalThis.fetch;
	t.after(() => {
		globalThis.fetch = originalFetch;
	});

	const sampleMd = '# A day at IIT Bombay\n\nBody text.';
	let fetchedUrl = '';
	let fetchedAccept = '';

	globalThis.fetch = (async (input: URL | RequestInfo, init?: RequestInit) => {
		fetchedUrl = String(input);
		fetchedAccept = new Headers(init?.headers).get('accept') ?? '';
		if (fetchedUrl.endsWith('/blog/stories/a-day-at-iit-bombay.md')) {
			return new Response(sampleMd, {
				status: 200,
				headers: { 'content-type': 'text/markdown; charset=utf-8' },
			});
		}
		return new Response('<html>404</html>', {
			status: 404,
			headers: { 'content-type': 'text/html; charset=utf-8' },
		});
	}) as typeof fetch;

	const htmlFallback = () =>
		Promise.resolve(
			new Response('<html>HTML</html>', {
				status: 200,
				headers: { 'content-type': 'text/html; charset=utf-8' },
			}),
		);

	const context = { next: htmlFallback } as Parameters<typeof markdownNegotiation>[1];

	// Negotiated markdown response
	const mdRes = await markdownNegotiation(
		new Request('https://bwh.tech/blog/stories/a-day-at-iit-bombay/', {
			headers: { accept: 'text/markdown, text/html;q=0.9' },
		}),
		context,
	);
	assert.equal(mdRes.status, 200);
	assert.equal(fetchedUrl, 'https://bwh.tech/blog/stories/a-day-at-iit-bombay.md');
	assert.equal(fetchedAccept, 'text/plain');
	assert.equal(mdRes.headers.get('content-type'), 'text/markdown; charset=utf-8');
	assert.equal(mdRes.headers.get('vary'), 'Accept');
	assert.equal(mdRes.headers.get('netlify-vary'), 'header=Accept');
	assert.equal(mdRes.headers.get('x-markdown-tokens'), String(estimateTokens(sampleMd)));
	assert.equal(mdRes.headers.get('content-signal'), CONTENT_SIGNAL);
	assert.equal(
		mdRes.headers.get('link'),
		'<https://bwh.tech/blog/stories/a-day-at-iit-bombay/>; rel="canonical"',
	);
	assert.equal(await mdRes.text(), sampleMd);

	// HEAD request returns headers with empty body
	const headRes = await markdownNegotiation(
		new Request('https://bwh.tech/blog/stories/a-day-at-iit-bombay/', {
			method: 'HEAD',
			headers: { accept: 'text/markdown' },
		}),
		context,
	);
	assert.equal(headRes.status, 200);
	assert.equal(headRes.headers.get('x-markdown-tokens'), String(estimateTokens(sampleMd)));
	assert.equal(await headRes.text(), '');

	// Lower-quality markdown falls back to HTML
	const htmlRes = await markdownNegotiation(
		new Request('https://bwh.tech/blog/stories/a-day-at-iit-bombay/', {
			headers: { accept: 'text/html, text/markdown;q=0.5' },
		}),
		context,
	);
	assert.equal(htmlRes.headers.get('content-type'), 'text/html; charset=utf-8');

	// Missing .md falls back to HTML rather than returning 404 HTML as markdown
	const missingRes = await markdownNegotiation(
		new Request('https://bwh.tech/blog/stories/does-not-exist/', {
			headers: { accept: 'text/markdown' },
		}),
		context,
	);
	assert.equal(missingRes.headers.get('content-type'), 'text/html; charset=utf-8');
});

test('markdown-routes redirects /.md aliases and enriches .md and llms.txt headers', async () => {
	const context = {
		next: () =>
			Promise.resolve(
				new Response('# Hello\n', {
					status: 200,
					headers: { 'content-type': 'text/plain' },
				}),
			),
	} as Parameters<typeof markdownRoutes>[1];

	const redirectRes = await markdownRoutes(
		new Request('https://bwh.tech/blog/stories/a-day-at-iit-bombay/.md'),
		context,
	);
	assert.equal(redirectRes.status, 301);
	assert.equal(
		redirectRes.headers.get('location'),
		'https://bwh.tech/blog/stories/a-day-at-iit-bombay.md',
	);

	const mdRes = await markdownRoutes(
		new Request('https://bwh.tech/blog/stories/a-day-at-iit-bombay.md'),
		context,
	);
	assert.equal(mdRes.status, 200);
	assert.equal(mdRes.headers.get('content-type'), 'text/markdown; charset=utf-8');
	assert.equal(mdRes.headers.get('content-signal'), CONTENT_SIGNAL);
	assert.equal(mdRes.headers.get('x-markdown-tokens'), '2');
	assert.equal(
		mdRes.headers.get('link'),
		'<https://bwh.tech/blog/stories/a-day-at-iit-bombay/>; rel="canonical"',
	);

	const llmsPlainRes = await markdownRoutes(new Request('https://bwh.tech/llms.txt'), context);
	assert.equal(llmsPlainRes.headers.get('content-type'), 'text/plain; charset=utf-8');
	assert.equal(llmsPlainRes.headers.get('vary'), 'Accept');

	const llmsMdRes = await markdownRoutes(
		new Request('https://bwh.tech/llms.txt', { headers: { accept: 'text/markdown' } }),
		context,
	);
	assert.equal(llmsMdRes.headers.get('content-type'), 'text/markdown; charset=utf-8');
});
