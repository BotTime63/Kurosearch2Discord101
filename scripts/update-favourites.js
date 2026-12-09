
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

function fail(message) {
  console.error(message);
  process.exit(1);
}

function isValidHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

// Validate operation.
if (!['add', 'remove'].includes(operation)) {
  fail('Invalid operation. Use add or remove.');
}

// Validate post ID.
if (!postId || !/^\d+$/.test(postId)) {
  fail('Invalid or missing post ID.');
}

// Parse and validate additional information when adding.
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

  if (!Array.isArray(links) || !links.every(isValidHttpUrl)) {
    fail('Links must be an array of valid HTTP or HTTPS URLs.');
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

// Create data folder if it does not exist.
fs.mkdirSync(dataDirectory, { recursive: true });

// Load existing favourites.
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

// Add or remove the post.
if (operation === 'add') {
  const existingIndex = favourites.findIndex(
    (item) => String(item.id) === postId
  );

  const favourite = {
    id: Number(postId),
    links,
    files,
    metadata
  };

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

// Save JSON file.
fs.writeFileSync(
  dataFile,
  JSON.stringify(favourites, null, 2) + '\n',
  'utf8'
);

console.log(`Total favourites: ${favourites.length}`);

// Configure Git identity.
execFileSync('git', ['config', 'user.name', 'github-actions[bot]']);

execFileSync('git', [
  'config',
  'user.email',
  '41898282+github-actions[bot]@users.noreply.github.com'
]);

// Stage the updated JSON file.
execFileSync('git', ['add', 'data/favourites.json']);

// Check whether there are changes to commit.
const changes = spawnSync('git', ['diff', '--cached', '--quiet']);

if (changes.status === 0) {
  console.log('No changes to commit.');
} else if (changes.status === 1) {
  execFileSync('git', [
    'commit',
    '-m',
    'Update Kurosearch favourites'
  ]);

  execFileSync('git', ['push', 'origin', 'HEAD:main']);

  console.log('Favourites successfully updated on GitHub.');
} else {
  fail('Could not check Git changes.');
}
