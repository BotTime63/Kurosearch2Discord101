
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const operation = process.env.OPERATION;
const postId = process.env.POST_ID;
const fileUrl = process.env.FILE_URL;
const linksJson = process.env.LINKS_JSON;
const filesJson = process.env.FILES_JSON;
const metadataJson = process.env.METADATA_JSON || '{}';

const dataDirectory = path.join(process.cwd(), 'data');
const dataFile = path.join(dataDirectory, 'favourites.json');
const statusFile = path.join(dataDirectory, 'discord-status.json');

function fail(message) {
	console.error(message);
	process.exit(1);
}

function isValidHttpUrl(value) {
	if (typeof value !== 'string' || !value.trim()) {
		return false;
	}

	try {
		const url = new URL(value.trim());
		return url.protocol === 'http:' || url.protocol === 'https:';
	} catch {
		return false;
	}
}

if (!['add', 'remove'].includes(operation)) {
	fail('Invalid operation. Use add or remove.');
}

if (!postId || !/^\d+$/.test(postId)) {
	fail('Invalid or missing post ID.');
}

let links = [];
let files = {};
let metadata = {};

if (operation === 'add') {
	if (!isValidHttpUrl(fileUrl)) {
		fail('Invalid or missing file URL.');
	}

	try {
		links = JSON.parse(linksJson);
		files = JSON.parse(filesJson);
		metadata = JSON.parse(metadataJson);
	} catch {
		fail('Could not parse links, files, or metadata JSON.');
	}

	if (!Array.isArray(links)) {
		fail('Links must be a JSON array.');
	}

	// Keep valid URLs and ignore standalone source labels
	// such as "bluesky:" and "deviantart:".
	const originalLinkCount = links.length;

	links = [
		...new Set(
			links
				.filter(isValidHttpUrl)
				.map((link) => link.trim())
		)
	];

	const discardedLinkCount =
		originalLinkCount - links.length;

	if (discardedLinkCount > 0) {
		console.log(
			`Ignored ${discardedLinkCount} invalid or duplicate link entries.`
		);
	}

	if (!links.includes(fileUrl.trim())) {
		links.push(fileUrl.trim());
	}

	if (
		typeof files !== 'object' ||
		files === null ||
		Array.isArray(files) ||
		!Object.values(files).every(isValidHttpUrl)
	) {
		fail('Files must be an object containing valid HTTP or HTTPS URLs.');
	}

	if (
		typeof metadata !== 'object' ||
		metadata === null ||
		Array.isArray(metadata)
	) {
		fail('Metadata must be a JSON object.');
	}
}

fs.mkdirSync(dataDirectory, { recursive: true });

let favourites = [];

if (fs.existsSync(dataFile)) {
	try {
		favourites = JSON.parse(fs.readFileSync(dataFile, 'utf8'));

		if (!Array.isArray(favourites)) {
			fail('favourites.json must contain a JSON array.');
		}
	} catch (error) {
		fail(`Could not read favourites.json: ${error.message}`);
	}
}

if (operation === 'add') {
	const existingIndex = favourites.findIndex(
		(item) => String(item.id) === postId
	);

	const existingFavourite =
		existingIndex === -1 ? null : favourites[existingIndex];

	const favourite = {
		id: Number(postId),
		links,
		files,
		metadata: {
			...metadata,
			...(Number.isInteger(existingFavourite?.metadata?.random_number)
				? { random_number: existingFavourite.metadata.random_number }
				: {})
		}
	};

	// Preserve Discord delivery checkpoints for the sender to validate.
	if (existingFavourite?.discord_delivery) {
		favourite.discord_delivery = existingFavourite.discord_delivery;
	}

	if (existingIndex === -1) {
		favourites.push(favourite);
		console.log(`Added post ${postId}.`);
	} else {
		favourites[existingIndex] = favourite;
		console.log(`Updated post ${postId}.`);
	}
} else {
	const previousLength = favourites.length;

	favourites = favourites.filter(
		(item) => String(item.id) !== postId
	);

	if (favourites.length < previousLength) {
		console.log(`Removed post ${postId}.`);
	} else {
		console.log(`Post ${postId} was not in the list.`);
	}
}

fs.writeFileSync(
	dataFile,
	JSON.stringify(favourites, null, 2) + '\n',
	'utf8'
);

// Update only the queue count, preserving all other Discord status fields.
let discordStatus;

if (fs.existsSync(statusFile)) {
	try {
		discordStatus = JSON.parse(fs.readFileSync(statusFile, 'utf8'));

		if (
			typeof discordStatus !== 'object' ||
			discordStatus === null ||
			Array.isArray(discordStatus)
		) {
			fail('discord-status.json must contain a JSON object.');
		}
	} catch (error) {
		fail(`Could not read discord-status.json: ${error.message}`);
	}
} else {
	discordStatus = {
		status: 'idle',
		queue_count: 0,
		last_attempt_at: null,
		last_success_at: null,
		last_message: 'No Discord send has been recorded yet.',
		failed_post_id: null,
		completed_posts: 0
	};
}

discordStatus.queue_count = favourites.length;

fs.writeFileSync(
	statusFile,
	JSON.stringify(discordStatus, null, 2) + '\n',
	'utf8'
);

console.log(`Total favourites: ${favourites.length}`);
console.log(`Discord queue count updated: ${discordStatus.queue_count}`);

execFileSync('git', ['config', 'user.name', 'github-actions[bot]']);

execFileSync('git', [
	'config',
	'user.email',
	'41898282+github-actions[bot]@users.noreply.github.com'
]);

execFileSync('git', ['add', 'data/favourites.json', 'data/discord-status.json']);

const changes = spawnSync('git', ['diff', '--cached', '--quiet']);

if (changes.status === 0) {
	console.log('No changes to commit.');
} else if (changes.status === 1) {
	execFileSync('git', [
		'commit',
		'-m',
		'Update favourites and Discord queue count'
	]);

	execFileSync('git', ['push', 'origin', 'HEAD:main']);

	console.log('Favourites and Discord queue count successfully updated on GitHub.');
} else {
	fail('Could not check Git changes.');
}
