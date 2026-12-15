// @ts-check
import fs from 'node:fs';
import { createRequire } from 'node:module';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import vue from '@astrojs/vue';
import { defineConfig } from 'astro/config';
import { barrelImports, lucideIcons } from 'frappe-ui/vite';
import {
	prefersMarkdown,
	resolveMarkdownPath,
	resolveMarkdownRedirect,
} from './netlify/lib/negotiate.ts';

/**
 * frappe-ui's barrel imports `dayjs/esm`, and that import survives tree-shaking
 * because the module calls `dayjs.extend()` at load time. `dayjs/esm/index.js`
 * in turn imports `./constant` with no file extension — legal for a bundler,
 * rejected by Node's ESM resolver, which is what renders the pages at build
 * time. `ssr.noExternal` does not reach it, so resolve the subtree to absolute
 * file paths: a non-bare id is never externalised, and its relative imports
 * then go through Vite's own extension-guessing resolver.
 */
function bundleDayjsEsm() {
	const require = createRequire(import.meta.url);
	return {
		name: 'bundle-dayjs-esm',
		enforce: 'pre',
		resolveId(source) {
			if (source !== 'dayjs/esm' && !source.startsWith('dayjs/esm/')) return null;
			// CommonJS resolution, which fills in the `/index.js` the ESM one refuses to.
			return { id: require.resolve(source), external: false };
		},
	};
}

/**
 * Reads the path redirects out of netlify.toml. Host-level rules
 * (`https://blog.bwh.tech/*`) are skipped: they only mean anything once a
 * request has a production hostname.
 */
function readNetlifyRedirects() {
	const toml = fs.readFileSync(new URL('./netlify.toml', import.meta.url), 'utf-8');

	return toml
		.split('[[redirects]]')
		.slice(1)
		.map((block) => {
			const read = (key) => block.match(new RegExp(`^\\s*${key}\\s*=\\s*"([^"]*)"`, 'm'))?.[1];
			return { from: read('from'), to: read('to'), status: Number(read('status') ?? 301) };
		})
		.filter((rule) => rule.from?.startsWith('/') && rule.to);
}

/**
 * `astro dev` knows nothing about netlify.toml, so every short link the site
 * relies on — /meet, /school, /desk — 404s locally while working in production.
 * This replays the file's path rules in the dev server, off the same source, so
 * there is nothing to keep in sync. `netlify dev` serves them for real; this is
 * for the plain 4321 server.
 */
function netlifyRedirects() {
	return {
		name: 'netlify-redirects',
		apply: 'serve',
		configureServer(server) {
			const rules = readNetlifyRedirects();

			// Front of the stack rather than `use()`: Astro's own handler answers
			// every request, 404s included, so a middleware appended after it never
			// runs for exactly the paths this exists to catch.
			server.middlewares.stack.unshift({
				route: '',
				handle: (req, res, next) => {
					const [pathname] = (req.url ?? '/').split('?');
					const rule = rules.find(({ from }) =>
						from.endsWith('/*')
							? pathname.startsWith(from.slice(0, -1))
							: pathname === from || pathname === `${from}/`,
					);

					if (!rule) return next();

					const splat = rule.from.endsWith('/*') ? pathname.slice(rule.from.length - 1) : '';
					res.writeHead(rule.status, { Location: rule.to.replace(':splat', splat) });
					res.end();
				},
			});
		},
	};
}

/**
 * Mirrors `netlify/edge-functions/markdown-negotiation.ts` and
 * `markdown-routes.ts` in `astro dev`: rewrites requests with
 * `Accept: text/markdown` to their `.md` endpoint, and 301-redirects
 * `/.md` or `/index.md` aliases to the canonical `.md` path.
 */
function markdownNegotiation() {
	return {
		name: 'markdown-negotiation',
		apply: 'serve',
		configureServer(server) {
			server.middlewares.stack.unshift({
				route: '',
				handle: (req, res, next) => {
					const rawUrl = req.url ?? '/';
					const [pathname, query] = rawUrl.split('?');

					const redirectTarget = resolveMarkdownRedirect(pathname);
					if (redirectTarget) {
						res.writeHead(301, {
							Location: query ? `${redirectTarget}?${query}` : redirectTarget,
						});
						res.end();
						return;
					}

					if (
						(req.method === 'GET' || req.method === 'HEAD') &&
						prefersMarkdown(req.headers.accept)
					) {
						const mdPath = resolveMarkdownPath(pathname);
						if (mdPath) {
							req.url = query ? `${mdPath}?${query}` : mdPath;
							res.setHeader('Vary', 'Accept');
						}
					}

					return next();
				},
			});
		},
	};
}

// https://astro.build/config
export default defineConfig({
	site: 'https://bwh.tech',
	devToolbar: {
		enabled: false,
	},
	integrations: [
		vue({ devtools: false }),
		// A post that has to mount a component in the middle of its body is written
		// as index.mdx; every other post stays plain Markdown.
		mdx(),
		// Every public page, for search engines. Left out: the lab, the playground,
		// and /blog/<slug>/, which only redirects an old post URL to
		// /blog/<category>/<slug>/.
		sitemap({
			filter: (page) => {
				const { pathname } = new URL(page);
				return !/^\/(lab|playground)(\/|$)/.test(pathname) && !/^\/blog\/[^/]+\/$/.test(pathname);
			},
		}),
	],
	markdown: {
		syntaxHighlight: {
			type: 'shiki',
			// Mermaid blocks are rendered client-side by src/components/Mermaid.astro,
			// so they must reach the browser as plain text, not Shiki-highlighted spans.
			excludeLangs: ['mermaid', 'math'],
		},
		shikiConfig: {
			// Dual themes emit --shiki-light / --shiki-dark custom properties instead of
			// a hardcoded inline colour. src/styles/prose.css picks one per colour scheme.
			themes: {
				light: 'github-light-default',
				dark: 'github-dark-default',
			},
			defaultColor: false,
		},
	},
	vite: {
		plugins: [
			bundleDayjsEsm(),
			netlifyRedirects(),
			markdownNegotiation(),
			// Keeps `import { Button } from 'frappe-ui'` in source but resolves it to
			// the declaring module, so dev never serves the whole barrel.
			barrelImports(),
			// frappe-ui templates use `<LucideChevronDown />` with no import.
			lucideIcons(),
		],
		// frappe-ui ships raw .ts/.vue, so Vite has to compile it for the SSG render
		// rather than hand it to Node as a prebuilt external. dayjs is listed for the
		// same reason bundleDayjsEsm exists; the dev server needs both.
		ssr: { noExternal: ['frappe-ui', 'dayjs'] },
		// Not pre-bundlable: the dep optimiser cannot read .vue source. PhotoSwipe is
		// only reached through the lightbox's dynamic import, which the optimiser
		// does not crawl at startup: left to find it on the first click, Vite
		// reloads the page instead of opening the image.
		optimizeDeps: { exclude: ['frappe-ui'], include: ['photoswipe'] },
	},
});
