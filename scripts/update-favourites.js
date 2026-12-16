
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
const favouritesFile = path.join(dataDirectory, 'favourites.json');
const queueFile = path.join(dataDirectory, 'discord-queue.json');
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

function readArray(file, name) {
	if (!fs.existsSync(file)) {
		return [];
	}

	try {
		const value = JSON.parse(fs.readFileSync(file, 'utf8'));

		if (!Array.isArray(value)) {
			fail(`${name} must contain a JSON array.`);
		}

		return value;
	} catch (error) {
		fail(`Could not read ${name}: ${error.message}`);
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

	// Keep valid URLs and ignore standalone source labels.
	const originalLinkCount = links.length;

	links = [
		...new Set(
			links
				.filter(isValidHttpUrl)
				.map((link) => link.trim())
		)
	];

	const discardedLinkCount = originalLinkCount - links.length;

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

let favourites = readArray(favouritesFile, 'favourites.json');
let queue = readArray(queueFile, 'discord-queue.json');

if (operation === 'add') {
	const existingFavouriteIndex = favourites.findIndex(
		(item) => String(item.id) === postId
	);

	const existingQueueIndex = queue.findIndex(
		(item) => String(item.id) === postId
	);

	const existingFavourite =
		existingFavouriteIndex === -1
			? null
			: favourites[existingFavouriteIndex];

	const existingQueueItem =
		existingQueueIndex === -1
			? null
			: queue[existingQueueIndex];

	const randomNumber =
		existingFavourite?.metadata?.random_number ??
		existingQueueItem?.metadata?.random_number;

	const updatedMetadata = {
		...metadata,
		...(Number.isInteger(randomNumber)
			? { random_number: randomNumber }
			: {})
	};

	const favourite = {
		id: Number(postId),
		links,
		files,
		metadata: updatedMetadata
	};

	if (existingFavouriteIndex === -1) {
		favourites.push(favourite);
		console.log(`Added post ${postId} to personal favourites.`);
	} else {
		favourites[existingFavouriteIndex] = favourite;
		console.log(`Updated post ${postId} in personal favourites.`);
	}

	// Keep Discord delivery checkpoints in the Discord queue only.
	const queueItem = {
		...favourite,
		...(existingQueueItem?.discord_delivery
			? { discord_delivery: existingQueueItem.discord_delivery }
			: {})
	};

	if (existingQueueIndex === -1) {
		queue.push(queueItem);
		console.log(`Added post ${postId} to the Discord queue.`);
	} else {
		queue[existingQueueIndex] = queueItem;
		console.log(`Updated post ${postId} in the Discord queue.`);
	}
} else {
	const previousFavouriteCount = favourites.length;
	const previousQueueCount = queue.length;

	favourites = favourites.filter(
		(item) => String(item.id) !== postId
	);

	queue = queue.filter(
		(item) => String(item.id) !== postId
	);

	if (favourites.length < previousFavouriteCount) {
		console.log(`Removed post ${postId} from personal favourites.`);
	} else {
		console.log(`Post ${postId} was not in personal favourites.`);
	}

	if (queue.length < previousQueueCount) {
		console.log(`Removed post ${postId} from the Discord queue.`);
	}
}

// Save the two lists independently.
fs.writeFileSync(
	favouritesFile,
	JSON.stringify(favourites, null, 2) + '\n',
	'utf8'
);

fs.writeFileSync(
	queueFile,
	JSON.stringify(queue, null, 2) + '\n',
	'utf8'
);

// Update the queue count while preserving the other Discord status fields.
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

discordStatus.queue_count = queue.length;

fs.writeFileSync(
	statusFile,
	JSON.stringify(discordStatus, null, 2) + '\n',
	'utf8'
);

console.log(`Total personal favourites: ${favourites.length}`);
console.log(`Total Discord queue items: ${queue.length}`);

execFileSync('git', ['config', 'user.name', 'github-actions[bot]']);

execFileSync('git', [
	'config',
	'user.email',
	'41898282+github-actions[bot]@users.noreply.github.com'
]);

execFileSync('git', [
	'add',
	'data/favourites.json',
	'data/discord-queue.json',
	'data/discord-status.json'
]);

const changes = spawnSync('git', ['diff', '--cached', '--quiet']);

if (changes.status === 0) {
	console.log('No changes to commit.');
} else if (changes.status === 1) {
	execFileSync('git', [
		'commit',
		'-m',
		'Update personal favourites and Discord queue'
	]);

	execFileSync('git', ['push', 'origin', 'HEAD:main']);

	console.log('Personal favourites and Discord queue successfully updated.');
} else {
	fail('Could not check Git changes.');
}
