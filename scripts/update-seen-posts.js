
const fs = require('node:fs');
const path = require('node:path');

const DATA_FILE = path.join(__dirname, '..', 'data', 'seen-posts.json');

function readSeenPosts() {
	try {
		const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));

		if (!Array.isArray(data.seen_post_ids)) {
			throw new Error('seen_post_ids must be an array.');
		}

		return data.seen_post_ids;
	} catch (error) {
		if (error.code === 'ENOENT') {
			return [];
		}

		throw error;
	}
}

function main() {
	const operation = process.env.OPERATION;
	const rawIds = process.env.POST_IDS_JSON || '[]';

	if (!['add', 'clear'].includes(operation)) {
		throw new Error(`Unsupported operation: ${operation}`);
	}

	const existingIds = readSeenPosts();

	if (operation === 'clear') {
		fs.writeFileSync(
			DATA_FILE,
			JSON.stringify({ seen_post_ids: [] }, null, 2) + '\n'
		);

		console.log('Seen-post history cleared.');
		return;
	}

	const incomingIds = JSON.parse(rawIds);

	if (!Array.isArray(incomingIds)) {
		throw new Error('POST_IDS_JSON must contain a JSON array.');
	}

	const validIds = incomingIds.filter(
		(id) => Number.isSafeInteger(id) && id > 0
	);

	const mergedIds = [...new Set([...existingIds, ...validIds])].sort(
		(a, b) => a - b
	);

	fs.writeFileSync(
		DATA_FILE,
		JSON.stringify({ seen_post_ids: mergedIds }, null, 2) + '\n'
	);

	console.log(
		`Seen-post history updated. Total unique IDs: ${mergedIds.length}`
	);
}

main();
