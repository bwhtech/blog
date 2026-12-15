/**
 * Makes every image in a post open full screen. This module is the part that
 * loads with the page: it marks the images and listens for clicks and keys.
 * PhotoSwipe and its CSS (lightbox-viewer.ts) load on the first hover, focus or
 * click, so a reader who never opens an image never downloads them.
 */

/** Images inside a link already go somewhere. Islands and cards (.not-prose) are not post images. */
const POST_IMAGES = '.prose-v3 img:not(a img):not(.not-prose img)';
/** A <Gallery> sits in .not-prose for its own styling, but its slides are post images. */
const GALLERY_SLIDES = '.prose-v3 [data-gallery-track] img';

let viewer: Promise<typeof import('./lightbox-viewer')> | undefined;

export function initLightbox() {
	markImages();
	if (document.documentElement.dataset.lightbox) return;
	// Guard on <html>, not a module variable: see the same guard in src/utils/sound.ts.
	document.documentElement.dataset.lightbox = 'true';

	document.addEventListener('click', onClick);
	document.addEventListener('keydown', onKeydown);
	document.addEventListener('pointerover', onIntent, { passive: true });
	document.addEventListener('focusin', onIntent);
}

function markImages() {
	for (const img of document.querySelectorAll<HTMLImageElement>(POST_IMAGES)) {
		if (img.dataset.zoomable) continue;
		img.dataset.zoomable = 'true';
		img.tabIndex = 0;
		img.setAttribute('role', 'button');
		img.setAttribute('aria-haspopup', 'dialog');
		img.setAttribute('aria-label', img.alt ? `View full size: ${img.alt}` : 'View image full size');
	}
	// No tabindex on slides: the gallery track takes focus, and Enter opens the slide on screen.
	for (const img of document.querySelectorAll<HTMLImageElement>(GALLERY_SLIDES)) {
		img.dataset.zoomable = 'true';
	}
}

function onClick(event: MouseEvent) {
	const img = zoomableFrom(event.target);
	if (!img) return;
	event.preventDefault();
	open(img);
}

function onKeydown(event: KeyboardEvent) {
	if (event.key !== 'Enter' && event.key !== ' ') return;
	const target = event.target as HTMLElement;

	if (target.matches?.('img[data-zoomable]')) {
		event.preventDefault();
		open(target as HTMLImageElement);
		return;
	}

	if (event.key === 'Enter' && target.matches?.('[data-gallery-track]')) {
		const slides = target.querySelectorAll<HTMLImageElement>('img[data-zoomable]');
		const current = slides[Math.round(target.scrollLeft / (target.clientWidth || 1))];
		if (!current) return;
		event.preventDefault();
		open(current);
	}
}

/** A hover or focus usually comes right before the click, so fetch the viewer now. */
function onIntent(event: Event) {
	if (zoomableFrom(event.target)) loadViewer();
}

function zoomableFrom(target: EventTarget | null) {
	if (!(target instanceof HTMLImageElement)) return null;
	return target.dataset.zoomable ? target : null;
}

/**
 * A fast double click sends two clicks while the viewer is still loading, and
 * each would open its own. `.pswp` covers the time the viewer is on screen.
 */
let opening = false;

async function open(img: HTMLImageElement) {
	if (opening || document.querySelector('.pswp')) return;
	opening = true;
	try {
		const images = [...document.querySelectorAll<HTMLImageElement>('img[data-zoomable]')];
		const { openViewer } = await loadViewer();
		openViewer(images, Math.max(images.indexOf(img), 0));
	} finally {
		opening = false;
	}
}

function loadViewer() {
	viewer ??= import('./lightbox-viewer');
	return viewer;
}
