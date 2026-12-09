
import fs from 'node:fs';
import path from 'node:path';

const operation = process.env.OPERATION;
const postId = process.env.POST_ID;
const fileUrl = process.env.FILE_URL;

const dataDirectory = path.join(process.cwd(), 'data');
const dataFile = path.join(dataDirectory, 'favourites.json');

function fail(message) {
	console.error(message);
	process.exit(1);
}

// Validate the requested operation.
if (!['add', 'remove'].includes(operation)) {
	fail('Invalid operation. Use add or remove.');
}

// Validate the post ID.
if (!postId || !/^\d+$/.test(postId)) {
	fail('Invalid or missing post ID.');
}

// Validate the URL for additions.
if (operation === 'add') {
	try {
		const url = new URL(fileUrl);

		if (!['http:', 'https:'].includes(url.protocol)) {
			fail('Only HTTP and HTTPS URLs are allowed.');
		}
	} catch {
		fail('Invalid or missing file URL.');
	}
}

// Create the data folder if necessary.
fs.mkdirSync(dataDirectory, { recursive: true });

// Load existing favourites, or start with an empty list.
let favourites = [];

if (fs.existsSync(dataFile)) {
	try {
		favourites = JSON.parse(fs.readFileSync(dataFile, 'utf8'));

		if (!Array.isArray(favourites)) {
			fail('The favourites JSON file must contain an array.');
		}
	} catch (error) {
		fail(`Could not read favourites.json: ${error.message}`);
	}
}

// Add or remove the requested favourite.
if (operation === 'add') {
	const existingIndex = favourites.findIndex(
		(item) => String(item.id) === postId
	);

	const favourite = {
		id: Number(postId),
		file_url: fileUrl
	};

	if (existingIndex === -1) {
		favourites.push(favourite);
		console.log(`Added favourite post ${postId}.`);
	} else {
		favourites[existingIndex] = favourite;
		console.log(`Updated favourite post ${postId}.`);
	}
} else {
	const previousLength = favourites.length;

	favourites = favourites.filter(
		(item) => String(item.id) !== postId
	);

	if (favourites.length === previousLength) {
		console.log(`Post ${postId} was not in the favourites list.`);
	} else {
		console.log(`Removed favourite post ${postId}.`);
	}
}

// Save the updated JSON file.
fs.writeFileSync(
	dataFile,
	JSON.stringify(favourites, null, 2) + '\n',
	'utf8'
);

console.log(`Favourites saved. Total entries: ${favourites.length}`);

// Commit and push the updated JSON file.
import { execFileSync } from 'node:child_process';

execFileSync('git', ['config', 'user.name', 'github-actions[bot]']);
execFileSync('git', [
	'config',
	'user.email',
	'41898282+github-actions[bot]@users.noreply.github.com'
]);

execFileSync('git', ['add', 'data/favourites.json']);

const hasChanges = execFileSync(
	'git',
	['diff', '--cached', '--quiet'],
	{ stdio: 'ignore' }
);

