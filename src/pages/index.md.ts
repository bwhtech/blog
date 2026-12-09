import type { APIRoute } from 'astro';

import {
	CONTRIBUTIONS,
	COURSES,
	CS17,
	FAQ,
	HEADLINE,
	HOME_TOWN,
	LEGAL_NAME,
	NAMED_PARTNERS,
	OFFERS,
	OPEN_SOURCE,
	PROCESS,
	YOUTUBE,
	isTBD,
} from '../data/landing';
import { absoluteUrl, getPostMarkdownHref, markdownResponse } from '../utils/markdown';
import { getPublishedPosts } from '../utils/posts';

export const GET: APIRoute = async ({ site }) => {
	const recentPosts = (await getPublishedPosts()).slice(0, 5);

	const lines: string[] = [
		`# ${LEGAL_NAME}`,
		'',
		`> ${HEADLINE.title} ${HEADLINE.lede}`,
		'',
		`Based in ${HOME_TOWN}. Canonical: ${absoluteUrl('/', site)}`,
		'',
		'## What We Do',
		'',
		...OFFERS.flatMap((offer) => [
			`### ${offer.title}`,
			'',
			offer.summary,
			'',
			...offer.items.map((item) => `- ${item}`),
			'',
		]),
		'## How We Work',
		'',
		...PROCESS.map((step, i) => `${i + 1}. **${step.title}**: ${step.body}`),
		'',
		'## Open Source & Community',
		'',
		`- ${CONTRIBUTIONS.total}+ merged pull requests across Frappe repositories (${CONTRIBUTIONS.byRepo.map((r) => `${r.repo}: ${r.count}`).join(', ')}).`,
		`- ${OPEN_SOURCE.repos} public repositories on [GitHub](${OPEN_SOURCE.href}), including ${OPEN_SOURCE.highlights.join(', ')}.`,
		`- YouTube ([Build With Hussain](${YOUTUBE.href})): ${YOUTUBE.subscribers} subscribers, ${YOUTUBE.videos} videos, ${YOUTUBE.views} views.`,
		'- Frappe School courses taught by Hussain:',
		...COURSES.map((c) => `  - ${c.title} (${c.learners.toLocaleString('en-US')} enrolments)`),
		'',
		`## ${CS17.name}`,
		'',
		`${CS17.name} (${CS17.href}) is our programme in ${CS17.place}, started ${CS17.started}. ${CS17.partners}.`,
		'',
		...CS17.facts.map((fact) => `- ${fact}`),
		'',
		'## Partners',
		'',
		...NAMED_PARTNERS.map((p) => {
			const title = p.fullName && !isTBD(p.fullName) ? `${p.name} (${p.fullName})` : p.name;
			const details = [!isTBD(p.sector) ? p.sector : '', !isTBD(p.place) ? p.place : '']
				.filter(Boolean)
				.join(', ');
			const work = !isTBD(p.work) ? ` — ${p.work}` : '';
			return `- **${title}**${details ? ` (${details})` : ''}${work}`;
		}),
		'',
		'## Frequently Asked Questions',
		'',
		...FAQ.flatMap((item) => [`### ${item.q}`, '', item.a, '']),
		'## Recent Writing',
		'',
		...recentPosts.map(
			(post) =>
				`- [${post.data.title}](${absoluteUrl(getPostMarkdownHref(post), site)}): ${post.data.description}`,
		),
		'',
		'## Key Links',
		'',
		`- [All blog posts](${absoluteUrl('/blog.md', site)})`,
		`- [Train Your Team](${absoluteUrl('/train-your-team.md', site)})`,
		`- [LLMs index](${absoluteUrl('/llms.txt', site)})`,
		`- [Full blog archive for LLMs](${absoluteUrl('/llms-full.txt', site)})`,
		`- [Book a call](${absoluteUrl('/meet', site)})`,
		'',
	];

	return markdownResponse(lines.join('\n'), {
		canonicalUrl: absoluteUrl('/', site),
	});
};
