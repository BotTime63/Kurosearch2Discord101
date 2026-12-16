
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_FILE = path.join(__dirname, '..', 'data', 'seen-posts.json');

function fail(message) {
	throw new Error(message);
}

function readSeenPosts() {
	try {
		const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));

		if (!Array.isArray(data.seen_post_ids)) {
			fail('seen_post_ids must be an array.');
		}

		return data.seen_post_ids;
	} catch (error) {
		if (error.code === 'ENOENT') {
			return [];
		}

		throw error;
	}
}

function validateIds(ids) {
	if (!Array.isArray(ids)) {
		fail('POST_IDS_JSON must contain a JSON array.');
	}

	if (!ids.every((id) => Number.isSafeInteger(id) && id > 0)) {
		fail('Every seen post ID must be a positive safe integer.');
	}

	return [...new Set(ids)].sort((a, b) => a - b);
}

function saveSeenPosts(ids) {
	fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });

	fs.writeFileSync(
		DATA_FILE,
		JSON.stringify({ seen_post_ids: ids }, null, 2) + '\n',
		'utf8'
	);
}

function main() {
	const operation = process.env.OPERATION;
	const rawIds = process.env.POST_IDS_JSON || '[]';

	if (!['add', 'upload', 'clear'].includes(operation)) {
		fail(`Unsupported operation: ${operation}`);
	}

	if (operation === 'clear') {
		saveSeenPosts([]);
		console.log('Seen-post history cleared.');
		return;
	}

	let incomingIds;

	try {
		incomingIds = validateIds(JSON.parse(rawIds));
	} catch (error) {
		fail(`Could not process seen post IDs: ${error.message}`);
	}

	if (operation === 'upload') {
		saveSeenPosts(incomingIds);

		console.log(
			`Seen-post history replaced. Total unique IDs: ${incomingIds.length}`
		);

		return;
	}

	const existingIds = readSeenPosts();

	const mergedIds = [...new Set([...existingIds, ...incomingIds])].sort(
		(a, b) => a - b
	);

	saveSeenPosts(mergedIds);

	console.log(
		`Seen-post history updated. Total unique IDs: ${mergedIds.length}`
	);
}

main();
