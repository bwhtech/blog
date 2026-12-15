import PhotoSwipe, { type Bounds, type SlideData, type ZoomLevelOption } from 'photoswipe';
import 'photoswipe/style.css';
import './lightbox.css';

/**
 * The full-screen viewer, built on PhotoSwipe. It loads only when a reader is
 * about to open an image (see lightbox.ts). All the images in a post are one
 * set, in page order, so the arrows step through the whole post.
 */

interface LightboxSlide extends SlideData {
	element: HTMLImageElement;
	caption: string;
}

/** Hidden while its copy is open, so the zoom looks like the image itself lifting off the page. */
const SOURCE_HIDDEN = 'lightboxSource';
const ZOOM_STEP = 1.5;

const ICONS = {
	close: icon('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
	// The vertical bar hides while zoomed in (PhotoSwipe's CSS), turning + into −.
	zoom: icon(
		'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/><path d="M8 11h6"/><path class="pswp__zoom-icn-bar-v" d="M11 8v6"/>',
	),
	prev: icon('<path d="m15 18-6-6 6-6"/>'),
	next: icon('<path d="m9 18 6-6-6-6"/>'),
};

export function openViewer(images: HTMLImageElement[], index: number) {
	const slides = images.map(toSlide);
	const pswp = new PhotoSwipe({
		dataSource: slides,
		index,
		mainClass: 'lightbox',
		bgOpacity: 1,
		spacing: 0.08,
		loop: false,
		wheelToZoom: true,
		paddingFn,
		initialZoomLevel: 'fit',
		secondaryZoomLevel,
		maxZoomLevel,
		showHideAnimationType: 'zoom',
		showAnimationDuration: 320,
		hideAnimationDuration: 280,
		zoomAnimationDuration: 280,
		easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
		closeTitle: 'Close (Esc)',
		zoomTitle: 'Zoom (Z)',
		arrowPrevTitle: 'Previous image',
		arrowNextTitle: 'Next image',
		closeSVG: ICONS.close,
		zoomSVG: ICONS.zoom,
		arrowPrevSVG: ICONS.prev,
		arrowNextSVG: ICONS.next,
		indexIndicatorSep: ' / ',
		errorMsg: 'This image could not be loaded.',
		// Done in onClose: PhotoSwipe's own return runs while the image is still hidden, and fails.
		returnFocus: false,
	});

	// Typed as always set, but PhotoSwipe takes undefined to mean "fade instead of zoom".
	pswp.addFilter('thumbBounds', (_bounds, data) => onScreenBounds(data as LightboxSlide) as Bounds);
	pswp.on('uiRegister', () => registerCaption(pswp));
	pswp.on('keydown', (event) => onZoomKey(pswp, event.originalEvent) && event.preventDefault());
	pswp.on('change', () => onSlideChange(pswp));
	pswp.on('destroy', () => onClose(pswp));
	pswp.init();
	measureUnsized(pswp, slides);
}

/**
 * A GIF from public/ has no width or height attributes, and below the fold it
 * has not loaded yet either. PhotoSwipe cannot lay out a slide without a size,
 * so fetch the file (from cache once the page has it) and redraw the slide.
 */
function measureUnsized(pswp: PhotoSwipe, slides: LightboxSlide[]) {
	slides.forEach((slide, index) => {
		if (slide.width && slide.height) return;
		const probe = new Image();
		probe.onload = () => {
			slide.width = probe.naturalWidth;
			slide.height = probe.naturalHeight;
			if (!pswp.isDestroying) pswp.refreshSlideContent(index);
		};
		probe.src = slide.src!;
	});
}

function toSlide(img: HTMLImageElement): LightboxSlide {
	const { width, height } = sizeOf(img);
	return {
		src: img.src,
		srcset: img.srcset || undefined,
		// The page has already decoded this file, so the open animation starts on a sharp image.
		msrc: img.currentSrc || img.src,
		width,
		height,
		alt: img.alt,
		element: img,
		caption: captionOf(img),
	};
}

/**
 * The file's own size, which the `width` attribute is not always: raw HTML in a
 * post sets it to the display width. A lazy image below the fold has no natural
 * size yet, so it falls back to the attributes Astro writes from the file.
 */
function sizeOf(img: HTMLImageElement) {
	if (img.naturalWidth) return { width: img.naturalWidth, height: img.naturalHeight };
	return { width: Number(img.getAttribute('width')) || 0, height: Number(img.getAttribute('height')) || 0 };
}

function captionOf(img: HTMLImageElement) {
	const figcaption = img.closest('figure')?.querySelector('figcaption');
	return (img.dataset.caption || figcaption?.textContent || img.alt || '').trim();
}

/** Room for the top bar, the side arrows and the caption, so none of them covers the image. */
function paddingFn(viewport: { x: number; y: number }, data: SlideData) {
	const wide = viewport.x >= 768;
	const caption = (data as LightboxSlide).caption ? (wide ? 72 : 88) : 0;
	return {
		top: wide ? 64 : 56,
		bottom: Math.max(caption, wide ? 48 : 24),
		left: wide ? 72 : 0,
		right: wide ? 72 : 0,
	};
}

/**
 * The click-to-zoom level: the file at full size, or twice the fitted size for
 * an image that already fits. PhotoSwipe's default caps it at full size, so a
 * small image would open with nothing to zoom into.
 */
const secondaryZoomLevel: ZoomLevelOption = (levels) => Math.max(levels.fit * 2, Math.min(1, levels.fit * 3));

/** Pinch, wheel and keys go up to twice full size, enough to read small text in a screenshot. */
const maxZoomLevel: ZoomLevelOption = (levels) => Math.max(levels.fit * 4, 2);

/**
 * Where the image is drawn on the page, for the zoom from and back to it.
 * A gallery slide is `object-fit: contain` in a fixed box, so the image is
 * smaller than its element. Off screen (scrolled away while open), there is
 * nothing to zoom back to, and PhotoSwipe fades instead.
 */
function onScreenBounds(slide: LightboxSlide) {
	const rect = slide.element.getBoundingClientRect();
	if (!rect.width || rect.bottom < 0 || rect.top > window.innerHeight) return undefined;

	const ratio = (slide.width || rect.width) / (slide.height || rect.height);
	const w = Math.min(rect.width, rect.height * ratio);
	const h = w / ratio;
	return { x: rect.left + (rect.width - w) / 2, y: rect.top + (rect.height - h) / 2, w };
}

function registerCaption(pswp: PhotoSwipe) {
	pswp.ui?.registerElement({
		name: 'caption',
		className: 'lightbox-caption',
		order: 9,
		appendTo: 'root',
		onInit: (element) => {
			element.setAttribute('aria-live', 'polite');
			const render = () => {
				const caption = (pswp.currSlide?.data as LightboxSlide | undefined)?.caption ?? '';
				element.textContent = caption;
				element.hidden = !caption;
			};
			pswp.on('change', render);
			render();
		},
	});
}

/** + and − step the zoom, 0 fits the image again. PhotoSwipe itself has Z, the arrows and Esc. */
function onZoomKey(pswp: PhotoSwipe, event: KeyboardEvent) {
	const slide = pswp.currSlide;
	if (!slide || event.metaKey || event.ctrlKey || event.altKey) return false;

	const { min, max, initial } = slide.zoomLevels;
	const current = slide.currZoomLevel;
	const target = { '+': current * ZOOM_STEP, '=': current * ZOOM_STEP, '-': current / ZOOM_STEP, '0': initial }[
		event.key
	];
	if (target === undefined) return false;

	slide.zoomTo(Math.min(Math.max(target, min), max), undefined, pswp.options.zoomAnimationDuration);
	return true;
}

function onSlideChange(pswp: PhotoSwipe) {
	const slide = pswp.currSlide?.data as LightboxSlide | undefined;
	if (!slide) return;
	showSource(slide.element);
	syncGallery(slide.element);
}

/**
 * Shows the image again and focuses it: the one the viewer closed on, since
 * that is where the zoom back lands. A gallery slide is not focusable itself,
 * so its track takes focus. `preventScroll`, because the page is already there.
 */
function onClose(pswp: PhotoSwipe) {
	showSource(null);
	const element = (pswp.currSlide?.data as LightboxSlide | undefined)?.element;
	const target = element?.tabIndex === 0 ? element : element?.closest<HTMLElement>('[data-gallery-track]');
	if (target?.isConnected && pswp.element?.contains(document.activeElement)) target.focus({ preventScroll: true });
}

function showSource(element: HTMLImageElement | null) {
	document.querySelectorAll<HTMLElement>('[data-lightbox-source]').forEach((img) => delete img.dataset[SOURCE_HIDDEN]);
	if (element) element.dataset[SOURCE_HIDDEN] = 'true';
}

/**
 * Turns a <Gallery> on the page to the slide the viewer shows, so closing zooms
 * back into the slide on screen rather than one scrolled out of view.
 */
function syncGallery(element: HTMLImageElement) {
	const track = element.closest('[data-gallery-track]');
	const gallery = track?.closest<HTMLElement>('[data-gallery]');
	if (!track || !gallery) return;
	const index = [...track.querySelectorAll('img')].indexOf(element);
	gallery.dispatchEvent(new CustomEvent('gallery:show', { detail: index }));
}

function icon(paths: string) {
	return `<svg class="lightbox-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}
