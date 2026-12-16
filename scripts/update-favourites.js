
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const operation = process.env.OPERATION;
const postId = process.env.POST_ID;
const fileUrl = process.env.FILE_URL;
const linksJson = process.env.LINKS_JSON;
const filesJson = process.env.FILES_JSON;
const metadataJson = process.env.METADATA_JSON || '{}';
const favouritesJson = process.env.FAVOURITES_JSON;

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

if (!['add', 'remove', 'upload', 'clear'].includes(operation)) {
	fail('Invalid operation. Use add, remove, upload, or clear.');
}

fs.mkdirSync(dataDirectory, { recursive: true });

let favourites = readArray(favouritesFile, 'favourites.json');
let queue = [];

if (operation === 'upload') {
	if (!favouritesJson) {
		fail('Missing favourites_json input.');
	}

	try {
		favourites = JSON.parse(favouritesJson);
	} catch {
		fail('Could not parse favourites_json.');
	}

	if (!Array.isArray(favourites)) {
		fail('Uploaded favourites must be a JSON array.');
	}

	const seenIds = new Set();

	for (const favourite of favourites) {
		if (
			typeof favourite !== 'object' ||
			favourite === null ||
			!Number.isSafeInteger(Number(favourite.id)) ||
			Number(favourite.id) <= 0
		) {
			fail('Every uploaded favourite must have a valid positive post ID.');
		}

		const id = Number(favourite.id);

		if (seenIds.has(id)) {
			fail(`Duplicate favourite post ID: ${id}.`);
		}

		seenIds.add(id);
	}

	console.log(`Prepared ${favourites.length} personal favourites for upload.`);
} else if (operation === 'clear') {
	favourites = [];
	console.log('Cleared the personal favourites backup.');
} else {
	const postIdNumber = Number(postId);

	if (
		!postId ||
		!/^\d+$/.test(postId) ||
		!Number.isSafeInteger(postIdNumber) ||
		postIdNumber <= 0
	) {
		fail('Invalid or missing post ID.');
	}

	queue = readArray(queueFile, 'discord-queue.json');

	if (operation === 'add') {
		if (!isValidHttpUrl(fileUrl)) {
			fail('Invalid or missing file URL.');
		}

		let links = [];
		let files = {};
		let metadata = {};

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
			id: postIdNumber,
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
}

// Save the personal favourites backup.
fs.writeFileSync(
	favouritesFile,
	JSON.stringify(favourites, null, 2) + '\n',
	'utf8'
);

const filesToCommit = ['data/favourites.json'];

if (operation === 'add' || operation === 'remove') {
	// Individual changes also update the separate Discord queue.
	fs.writeFileSync(
		queueFile,
		JSON.stringify(queue, null, 2) + '\n',
		'utf8'
	);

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

	filesToCommit.push(
		'data/discord-queue.json',
		'data/discord-status.json'
	);

	console.log(`Total personal favourites: ${favourites.length}`);
	console.log(`Total Discord queue items: ${queue.length}`);
} else {
	console.log(`Total personal favourites: ${favourites.length}`);
	console.log('Discord queue and status were not changed.');
}

// Commit the changed files.
execFileSync('git', ['config', 'user.name', 'github-actions[bot]']);

execFileSync('git', [
	'config',
	'user.email',
	'41898282+github-actions[bot]@users.noreply.github.com'
]);

execFileSync('git', ['add', ...filesToCommit]);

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

	console.log('Personal favourites successfully updated on GitHub.');
} else {
	fail('Could not check Git changes.');
}
