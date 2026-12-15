## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

That server knows nothing about `netlify/functions/`, so likes and comments fall
back to an in-memory stub (`src/components/engagement/api.ts`). To
exercise the real functions and BWH OS, run Netlify's proxy in front of it:

```
astro dev --background            # 4321
netlify dev --target-port 4321 --command "astro dev logs --follow"
```

Then browse **http://localhost:8888**, not 4321. On 4321 the island silently
serves the stub, which looks exactly like a working backend. The `--command`
override is needed because `astro dev` daemonises when spawned without a TTY, so
Netlify sees its own dev command exit and shuts down; following the logs keeps a
process in the foreground.

The path redirects in `netlify.toml` are replayed on 4321 by the
`netlifyRedirects` dev plugin in `astro.config.mjs`, which reads that file
directly — so `/meet`, `/school` and the rest resolve locally instead of 404ing,
and there is no second copy of the list to keep in sync. Host-level rules are
skipped; only `netlify dev` can serve those.

## Commits

Never add yourself as a co-author. Do not put a `Co-Authored-By` trailer, a
generated-with note, or any other agent attribution in a commit message or a
pull request body. The person who asked for the work is the only author.

## Content

The site root is the landing page. Posts live under the `/blog` prefix and
author pages stay at `/author/<id>/`.

Each post is a folder. The folder path is the post URL after `/blog/`:

```
src/content/blog/<category>/<post-slug>/
  index.md
  screenshot.png      -> ![alt](./screenshot.png)
```

The category folder must have a matching entry in `CATEGORIES` in `src/consts.ts`.
The build fails otherwise. Tags are only tags; they no longer decide the URL.

`npm run new` scaffolds the folder and frontmatter as a draft. In a terminal it
is a step-by-step wizard (`@clack/prompts`, in `scripts/new-post/wizard.mjs`);
with a category and title as arguments it asks nothing, for scripts. clack's
multiselect echoes picks back in list order, whatever order they were ticked in,
so the byline order is asked for separately.

`authors` is a list of ids from `src/data/authors.yaml`, in byline order. Every
author gets the same treatment — an avatar and a linked name in the post header,
the full name list on post cards — and a shared post appears on each author's
page. Do not single out a "main" author.

Images referenced with a relative path go through Astro's image pipeline: they
are resized, converted to WebP, and a broken path fails the build. Use markdown
image syntax, not a raw `<img>` tag, or the path will not be resolved. To keep a
layout wrapper, leave blank lines around the image so markdown is still parsed:

```html
<figure style="max-width:500px; margin:1.5em auto;">

![](./screenshot.png)

<figcaption>Caption</figcaption>
</figure>
```

Astro cannot process GIF or video. Put those in `public/media/<post-slug>/` and
reference them by absolute path.

Author avatars live in `src/data/author-avatars/`, not `public/`, so the same
pipeline resizes and converts them. `avatar` in `src/data/authors.yaml` is a
path relative to that file and the schema declares it with Astro's `image()`
helper, so a wrong path fails the build. Two consumers do not take an
`ImageMetadata`: `scripts/generate-author-og.mjs` reads the original off disk
because its card renders at 300px, and the trainer list in `src/data/training.ts`
resolves a URL string through `getImage` for frappe-ui's `Avatar`.

Renaming a category folder changes the post URL. Add a 301 to `netlify.toml`
when that happens — and, because the post id is also the key likes and comments
are stored under, repoint the existing rows:

```sql
UPDATE post_likes SET post_id = 'new/slug' WHERE post_id = 'old/slug';
UPDATE comments   SET post_id = 'new/slug' WHERE post_id = 'old/slug';
```

## Lead magnet posts

A post that gives something away — `tutorial/the-erpnext-upgrade-playbook` is the first — carries
the signup form in its own body rather than at the foot:

- The post is `index.mdx`, not `index.md`, so it can import
  `src/components/islands/NewsletterForm.vue` and mount it where the form belongs. `@astrojs/mdx`
  is registered for exactly this; every other post stays plain Markdown.
- The form sits in a `<div class="not-prose">`. Without it the typography plugin restyles the
  card's own heading and text, and `HeadingAnchors.astro` hangs a `#` anchor off its `<h2>` —
  which is why that script skips anything inside `.not-prose`.
- The frontmatter sets `newsletter: false`. The flag is in the content schema and defaults to
  true; `BlogPostLayout.astro` reads it to drop the signup card at the foot, so the reader sees
  one form rather than two.
- The `placement` names a fixed BWH OS form id in `FORM_ID_FIXED` (`netlify/lib/frappe.ts`),
  not an environment variable — see the README.
- **OS delivers the file, not the site.** The Signup Form in OS links a Lead Magnet, whose PDF
  is a private file. Signing up sends the welcome email, and the download link in it carries the
  subscriber's token. Nothing in this repo has the file or a link to it, so the only way to the
  PDF is through an address that has confirmed it wants the list.

A ` ```mermaid ` code block becomes a diagram. Astro leaves the block
unhighlighted (`markdown.syntaxHighlight.excludeLangs` in `astro.config.mjs`)
and `src/components/Mermaid.astro` renders it in the browser, matching the
light or dark theme. Mermaid loads only on pages that contain a diagram.

## Image gallery

An `.mdx` post can show several images as one gallery. `<Gallery>` is passed to
every post in `src/pages/blog/[...slug].astro`, so the post needs no import:

```mdx
<Gallery>

![Before the change](./before.png)

![After the change](./after.png)

</Gallery>
```

- Put a blank line around each image. Without it, MDX does not parse the
  Markdown, and the path is not resolved.
- The alt text is the caption. The images go through the image pipeline as usual.
- Optional props: `aspectRatio` (default `'4 / 3'`), `label` (for screen readers)
  and `autoplay` (`autoplay` advances every 4 seconds, `autoplay={6000}` sets the
  delay in ms). Autoplay runs only while the gallery is half on screen and the tab
  is visible, pauses under the pointer or focus, and stops for good on the first
  swipe, click or key. It never starts under `prefers-reduced-motion`, and it
  mutes the caption's `aria-live` while it plays. It lives in `gallery-autoplay.ts`.
- On a phone, the reader swipes, with dots and an "n / total" counter. At 768px
  and wider, a thumbnail column sits beside the main image, and the arrows and
  the ←/→ keys also work. More than 10 images drop the dots and keep the counter.
- The component is in `src/components/gallery/`. The track is a native
  scroll-snap scroller, and `gallery-indicators.ts` moves the ring, the dot and
  the caption fade with the scroll on every frame. Do not add CSS transitions to
  those; they would lag the finger.
- It is a port of the CS17 blog's gallery (`NagariaHussain/foss_academy`,
  `src/components/ui/gallery/`), with frappe-ui colour tokens. A click on a
  slide, or Enter on the focused track, opens the slide in the lightbox below.

## Image lightbox

Click any image in a post and it opens full screen, with zoom. Nothing in the
post has to opt in. `src/components/lightbox/ImageLightbox.astro` is mounted by
`BlogPostLayout.astro`.

- It is PhotoSwipe 5, split in two. `lightbox.ts` loads with the page (~1.7 kB):
  it marks the images and listens for clicks and keys. `lightbox-viewer.ts`
  imports PhotoSwipe and its CSS (~16 kB gzip). It loads on the first hover,
  focus or click on an image, so a reader who never opens one never downloads it.
- An image opens if it is in `.prose-v3`, is not inside a link, and is not
  inside `.not-prose`. `<Gallery>` slides are the exception: the gallery is
  `.not-prose` for its own styling, but its slides open too. Thumbnails do not.
- All the images in a post are one set, in page order. The caption is the
  gallery caption, the `<figcaption>`, or the alt text, in that order.
- Zoom: click or double-tap, the wheel, a pinch, `Z`, `+` / `-`, and `0` to fit.
  The click-to-zoom level is the file at full size, or 2× for an image that
  already fits. The limit is 2× full size, enough to read small text in a
  screenshot.
- The backdrop is `--surface-base`, so the viewer follows light and dark mode.
  The colours are frappe-ui tokens, in `lightbox.css`.
- The image on the page is hidden while open (`data-lightbox-source`), so the
  zoom reads as the image itself lifting off. If it has scrolled off screen,
  PhotoSwipe fades instead. On a gallery slide, the viewer sends a
  `gallery:show` event so the gallery turns to the slide being shown, and the
  zoom back lands on it.
- `photoswipe` is in `optimizeDeps.include` in `astro.config.mjs`. Only a
  dynamic import reaches it, and without that line Vite finds it on the first
  click in `astro dev` and reloads the page instead of opening the image.

## Styling and Vue islands

Every design token comes from `frappe-ui` — the Espresso palette, the semantic
`surface-*` / `ink-*` / `outline-*` colours, the radius scale, the elevation and
focus effects, and the `text-<size>-<weight>` / `text-p-*` type utilities. They
are not copied into this repo. `tailwind.config.js` spreads
`frappe-ui/tailwind`'s preset; upgrading the package upgrades the tokens.

This pins the blog to Tailwind v3. frappe-ui ships a v3 preset and plugin and
has no v4 support, so do not upgrade Tailwind until it does.

Dark mode is `[data-theme="dark"]` on `<html>`, not a media query. An inline
script in `BaseHead.astro` stamps it before first paint, using the same
`localStorage.theme` contract as frappe-ui's `useColorScheme` (`light` | `dark` |
`system`). Anything reading the scheme must read the attribute.

`src/styles/prose.css` retunes `.prose` variables that the typography plugin
sets at the same specificity, so it is imported *after* `global.css` in
`BaseLayout.astro` rather than from inside it. Moving it earlier silently breaks
code-block colours in dark mode.

Vue islands live in `src/components/islands/` and their pages must use
`AppLayout.astro`, not `BaseLayout.astro`. AppLayout adds `src/styles/islands.css`,
a second Tailwind pass (`tailwind.islands.config.js`) that scans frappe-ui's own
source *and* the island sources. Without it the island renders unstyled; putting
those globs in the main config instead would add ~36 kB gzip (29 kB brotli) of
unused utilities to all 40 static pages. For the same reason `tailwind.config.js` excludes
`src/components/islands/**` — the islands pass already covers it.

`src/pages/playground.astro` is the working reference for an island. Component
demos under `src/components/islands/stories/` are copied from the matching file
in `node_modules/frappe-ui/src/components/<Name>/stories/`; each names its source
in a comment so it can be re-synced after an upgrade.

## Interaction sounds

`cuelume` synthesizes short interaction sounds with Web Audio — no audio files,
no runtime dependencies. Everything goes through `src/utils/sound.ts`, never the
package directly, because that module also sets the volume and mutes playback
under `prefers-reduced-motion`.

- `initSound()` sets that up and calls cuelume's `bind()`. It is called once,
  from the client script in `src/pages/train-your-team.astro`. `bind()`
  delegates from `document` in the capture phase, so it covers the Vue islands
  on that page even though they hydrate afterwards.
- It also builds a throwaway `AudioContext` at idle. The first one of a
  browsing session costs ~100 ms while Chrome starts the audio device, and
  cuelume builds its own lazily on the first sound — so without this the cost
  lands on a click, and a tab switch visibly drops frames. Later contexts are
  free, and closing the throwaway does not undo the warm-up.
- Its guard is `<html data-cuelume>`, not a module variable: a page script and
  an island are separate entry points, and two copies of the module would each
  bind their own listeners and double every sound.
- **Nothing sounds until the page has had a click or a keypress.** Chrome
  refuses to start audio without a user activation, and hover and scroll are
  not activations — so on a page nobody has clicked yet, hover cues are silent.
  cuelume checks `navigator.userActivation.hasBeenActive` and returns rather
  than fail. This is the platform, not a bug; do not go looking for one.
- Declarative for chrome (`data-cuelume-press`, `-release`, `-toggle`,
  `-hover`), imperative `cue(name)` for outcomes — a like, a posted comment, a
  failed request — and for the two `TabButtons`, whose model setter also fires
  for the segment that is already selected.
- frappe-ui's `Button` and `TabButtons` both set `inheritAttrs: false` and
  re-spread `$attrs` onto their root element, so a `data-cuelume-*` attribute
  written on the component does land on the real `<button>`.

`src/components/islands/ProductRow.vue` is the row of product logos, in both
the places it appears. It is an island only because frappe-ui's `Tooltip` needs
JavaScript — it replaced a native `title`, which was slow to appear and could
not be styled. Its `magnified` prop is the One Shot strip: padded keys, macOS
Dock magnification from `src/utils/dock.ts`, and a note per logo.

## Likes and comments

Every post page mounts `src/components/engagement/PostEngagement.astro` at the
foot of the article. It is not a Vue island: the markup is static, and a ~3 kB
script (`engagement.ts`, `CommentForm.ts`) fetches, likes and posts. The pieces
it builds at run time are `<template>` elements in the `.astro` file, so their
classes are in the main Tailwind pass.

The classes are the ones frappe-ui's Avatar, FormControl, Button, Alert,
Skeleton and Tooltip render, copied by hand. After a frappe-ui upgrade, compare
against the components in `node_modules/frappe-ui/src/components/` if the look
of those has changed. Two deliberate differences: the time tooltip is CSS
only, and right-aligned so its hidden bubble cannot widen the page on a phone.

The backend is three Netlify functions in `netlify/functions/`, sharing
`netlify/lib/`. They call BWH OS, the Frappe app that stores the likes and the
comments (`BWH Blog Post` and `BWH Blog Comment`, in `bwh_os/blog/api.py`). You
hide and delete comments in OS at `/os/blog/comments`.

Things worth knowing before changing any of it:

- **The post id is the key.** `<category>/<slug>`, threaded from
  `[...slug].astro` as `postId`. `netlify/lib/validate.ts` keeps its own copy of
  the category list, because a bundled function cannot import `src/consts.ts` —
  adding a category means adding it in both places.
- **OS does the rate limits.** Every write passes the reader's IP
  (`clientIp`), and OS counts requests per IP. A 429 from OS becomes a 429 here.
- **The email is dropped in exactly one place**, `toPublicComment` in
  `netlify/functions/engagement.ts`. It is never sent to the browser; it only
  seeds an avatar colour.
- **Comment bodies are plain text**, set with `textContent`. No markdown, no
  `innerHTML`, so there is nothing to sanitise. Keep it that way.
- **The GET is cached on Netlify's CDN for 60 seconds** (`netlify/lib/cache.ts`),
  and every like and comment purges that post's entry by cache tag, so a
  commenter still sees their own comment on reload. A comment hidden or deleted
  in OS is not a write the functions see, so it stays visible for up to a
  minute. The browser starts the GET on page load, not when the reader reaches
  the comments, so the skeleton is rarely seen.
- **localStorage is not the like control.** It stops the same browser
  double-liking; the per-IP-per-post limit in OS is what actually bounds
  abuse. Likes are one-way — there is no decrement endpoint
  on purpose.
- **Comments are invisible to search engines** and absent from `rss.xml` and OG
  cards, because the build has no knowledge of them. Accepted, not overlooked.
- **frappe-ui 1.0 removed the named radius aliases.** `rounded`, `rounded-lg`
  and `rounded-xl` all resolve to nothing; the scale is `rounded-1` (4px)
  through `rounded-9`, plus `rounded-full`.

The functions use the same `FRAPPE_URL` and `FRAPPE_API_TOKEN` as the
newsletter signup (see README, "Newsletter"). Locally they live in a gitignored
`.env`; production values exist only on Netlify.

Two CLI quirks cost an hour, so they are worth writing down. `--secret` requires
an explicit `--context`; and passing `--scope` alongside `--context` is rejected
outright, while passing `--scope` on its own **silently does nothing and still
exits 0**. So the scope stays at Netlify's default and has to be narrowed to
Functions in the UI if you want it. Nothing under `src/` reads these anyway, and
Astro only inlines `import.meta.env.PUBLIC_*` into the client bundle, so they
cannot reach the browser regardless.

Only the production context has values. Deploy previews and branch deploys have
none, so the engagement endpoints return 500 there and the island renders its
error state — set the development credentials on those contexts if you would
rather previews worked against a dev OS site.

## Markdown for agents and `llms.txt`

Every public page has a static Markdown counterpart built alongside its HTML:

- `/index.md`, `/blog.md`, `/train-your-team.md`, `/author/<id>.md`, and
  `/blog/<category>/<slug>.md` (from `src/pages/**/*.md.ts` and
  `src/utils/markdown.ts`).
- `/llms.txt` (curated site index per llmstxt.org) and `/llms-full.txt`
  (single-file concatenation of every published blog post).
- Each HTML page advertises its Markdown twin with
  `<link rel="alternate" type="text/markdown" ...>` and links `/llms.txt` in
  `BaseHead.astro`; blog posts also emit `BlogPosting` JSON-LD.

Content negotiation is handled by two Netlify Edge Functions in
`netlify/edge-functions/`, sharing `netlify/lib/negotiate.ts`:

- `markdown-negotiation.ts` is scoped with `header: { accept: 'text/markdown' }`
  so normal browser traffic never invokes it. When a client sends
  `Accept: text/markdown` with quality at least as high as `text/html`, it
  fetches the pre-built `.md` asset and returns it with `Content-Type:
  text/markdown; charset=utf-8`, `Vary: Accept`, `Netlify-Vary: header=Accept`,
  `X-Markdown-Tokens`, `Content-Signal`, and a canonical `Link` header.
- `markdown-routes.ts` sets the same headers on direct `.md` and `/llms*.txt`
  requests and 301-redirects `/.md` and `/index.md` aliases (such as
  `/blog/<cat>/<slug>/.md`) to the canonical `.md` path.
- `markdownNegotiation()` in `astro.config.mjs` replays both behaviours in
  `astro dev`, off the same `netlify/lib/negotiate.ts` helpers.
- Do not sniff `User-Agent` to swap HTML for Markdown — stick to RFC 9110
  `Accept` negotiation so CDN caching (`Vary: Accept`) and search crawlers stay
  clean.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
