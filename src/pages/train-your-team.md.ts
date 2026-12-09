import type { APIRoute } from 'astro';

import { FAQS, ONE_SHOT, PRODUCTS, REVIEWS, TBD, TRACKS, TRAINERS } from '../data/training';
import { absoluteUrl, getAuthorMarkdownHref, markdownResponse } from '../utils/markdown';

export const GET: APIRoute = async ({ site }) => {
	const answeredFaqs = FAQS.filter((faq) => faq.answer !== TBD);

	const lines: string[] = [
		'# Train Your Team',
		'',
		'> Hands-on training for teams that want to build, run, and get the most out of Frappeverse.',
		'',
		`Canonical: ${absoluteUrl('/train-your-team/', site)}`,
		`Book a call: ${absoluteUrl('/meet', site)}`,
		'',
		'## Training Tracks',
		'',
	];

	for (const track of TRACKS) {
		lines.push(`### ${track.label}`, '');
		if (track.blurb) lines.push(track.blurb, '');
		if (track.audience) lines.push(`*Audience: ${track.audience}*`, '');

		for (const program of track.programs) {
			lines.push(`#### ${program.title} (${program.format})`, '');
			lines.push(program.tagline, '');
			if (program.audience) lines.push(`- **Who it is for**: ${program.audience}`);
			if (program.covers.length > 0) {
				lines.push(`- **Covers**: ${program.covers.join(', ')}`);
			}
			if (program.products && program.products.length > 0) {
				const names = program.products.map((key) => PRODUCTS[key].label);
				lines.push(`- **Products**: ${names.join(', ')}`);
			}
			if (program.outcome) lines.push(`- **Outcome**: ${program.outcome}`);
			lines.push('');
		}

		if (track.addOns && track.addOns.length > 0) {
			lines.push(`**Optional deep-dives**: ${track.addOns.join(', ')}`, '');
		}
	}

	lines.push(
		`## ${ONE_SHOT.title} (${ONE_SHOT.format})`,
		'',
		ONE_SHOT.blurb,
		'',
		...ONE_SHOT.highlights.map((item) => `- ${item}`),
		`- **Price**: ${ONE_SHOT.price} (${ONE_SHOT.priceNote})`,
		`- **Products**: ${ONE_SHOT.products.map((key) => PRODUCTS[key].label).join(', ')}`,
		`- **Booking**: [${ONE_SHOT.cta.label}](${ONE_SHOT.cta.href})`,
		'',
		'## Trainers',
		'',
		...TRAINERS.map((trainer) => {
			const link = trainer.href
				? `[${trainer.name}](${absoluteUrl(getAuthorMarkdownHref(trainer.href.replace(/^\/author\/|\/$/g, '')), site)})`
				: trainer.name;
			return `- **${link}** (${trainer.role}): ${trainer.bio}`;
		}),
		'',
		'## Learner Feedback',
		'',
		...REVIEWS.map((review) => {
			const who = review.context ? `${review.name} (${review.context})` : review.name;
			return `> "${review.quote}" — ${who}`;
		}),
		'',
	);

	if (answeredFaqs.length > 0) {
		lines.push(
			'## Frequently Asked Questions',
			'',
			...answeredFaqs.flatMap((faq) => [`### ${faq.question}`, '', faq.answer, '']),
		);
	}

	return markdownResponse(lines.join('\n'), {
		canonicalUrl: absoluteUrl('/train-your-team/', site),
	});
};
