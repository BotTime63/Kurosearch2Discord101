
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const botToken = process.env.DISCORD_BOT_TOKEN;
const channelId = process.env.DISCORD_CHANNEL_ID;

const dataFile = path.join(
  process.cwd(),
  'data',
  'favourites.json'
);

const discordUrl =
  `https://discord.com/api/v10/channels/${channelId}/messages`;

const separator = '--------------------';

function fail(message) {
  throw new Error(message);
}

function saveFavourites(favourites) {
  fs.writeFileSync(
    dataFile,
    JSON.stringify(favourites, null, 2) + '\n',
    'utf8'
  );
}

function getLinks(post) {
  const links = [
    ...(Array.isArray(post.links) ? post.links : []),
    ...(post.files && typeof post.files === 'object'
      ? Object.values(post.files)
      : []),
    post.file_url
  ];

  // Always include the official Kurosearch post.
  links.unshift(`https://kurosearch.com/post?id=${post.id}`);

  // Remove duplicates and invalid URLs.
  return [...new Set(links.filter((value) => {
    if (typeof value !== 'string') return false;

    try {
      const url = new URL(value);
      return url.protocol === 'https:' || url.protocol === 'http:';
    } catch {
      return false;
    }
  }))];
}

function makePostMessage(post) {
  const metadata =
    post.metadata && typeof post.metadata === 'object'
      ? post.metadata
      : {};

  // Generate once and keep the number in the queue for retries.
  if (
    !Number.isInteger(metadata.random_number) ||
    metadata.random_number < 1 ||
    metadata.random_number > 999
  ) {
    metadata.random_number =
      Math.floor(Math.random() * 999) + 1;

    post.metadata = metadata;
  }

  const lines = [
    `**Kurosearch Favourite #${metadata.random_number}**`,
    `Post ID: ${post.id}`,
    `Title: ${metadata.title || `Kurosearch Post ${post.id}`}`,
    `Score: ${metadata.score ?? 'Unknown'}`,
    `Rating: ${metadata.rating ?? 'Unknown'}`
  ];

  if (metadata.artists?.length) {
    lines.push(`Artists: ${metadata.artists.join(', ')}`);
  }

  if (metadata.characters?.length) {
    lines.push(`Characters: ${metadata.characters.join(', ')}`);
  }

  if (metadata.copyrights?.length) {
    lines.push(`Copyrights: ${metadata.copyrights.join(', ')}`);
  }

  if (metadata.tags?.length) {
    lines.push(`Tags: ${metadata.tags.join(', ')}`);
  }

  return lines.join('\n');
}

async function sendDiscordMessage(content) {
  if (content.length > 2000) {
    fail('A Discord message exceeded the 2000-character limit.');
  }

  // Retry Discord rate limits.
  for (let attempt = 1; attempt <= 6; attempt++) {
    const response = await fetch(discordUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${botToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        content,
        allowed_mentions: { parse: [] },
        flags: 4
      })
    });

    if (response.ok) {
      return;
    }

    if (response.status === 429) {
      const result = await response.json();
      const waitSeconds = Number(result.retry_after) || 2;

      console.log(
        `Discord rate limit. Waiting ${waitSeconds} seconds...`
      );

      await new Promise((resolve) =>
        setTimeout(resolve, waitSeconds * 1000)
      );

      continue;
    }

    const errorText = await response.text();

    fail(
      `Discord returned ${response.status}: ${errorText}`
    );
  }

  fail('Discord rate limit retries exceeded.');
}

function commitQueueChanges() {
  execFileSync('git', [
    'config',
    'user.name',
    'github-actions[bot]'
  ]);

  execFileSync('git', [
    'config',
    'user.email',
    '41898282+github-actions[bot]@users.noreply.github.com'
  ]);

  execFileSync('git', ['add', 'data/favourites.json']);

  const changes = spawnSync('git', [
    'diff',
    '--cached',
    '--quiet'
  ]);

  if (changes.status === 0) {
    console.log('No queue changes to commit.');
    return;
  }

  if (changes.status !== 1) {
    fail('Could not check Git changes.');
  }

  execFileSync('git', [
    'commit',
    '-m',
    'Remove successfully sent Discord favourites'
  ]);

  execFileSync('git', ['push', 'origin', 'HEAD:main']);

  console.log('Updated favourites.json on GitHub.');
}

async function main() {
  if (!botToken || !channelId) {
    fail('Missing Discord bot token or channel ID secret.');
  }

  if (!fs.existsSync(dataFile)) {
    console.log('No favourites.json file found.');
    return;
  }

  let favourites = JSON.parse(
    fs.readFileSync(dataFile, 'utf8')
  );

  if (!Array.isArray(favourites)) {
    fail('favourites.json must contain a JSON array.');
  }

  if (favourites.length === 0) {
    console.log('No favourites waiting to be sent.');
    return;
  }

  console.log(`Found ${favourites.length} queued favourites.`);

  let completedCount = 0;
  let previousPostSent = false;

  try {
    while (favourites.length > 0) {
      const post = favourites[0];

      if (!post || !post.id) {
        fail('Found a favourite with a missing post ID.');
      }

      // Separate different posts with their own Discord message.
      if (previousPostSent) {
        await sendDiscordMessage(separator);
      }

      console.log(`Sending Kurosearch post ${post.id}...`);

      // Save the random number before attempting delivery.
      const metadata = post.metadata ?? {};
      if (
        !Number.isInteger(metadata.random_number) ||
        metadata.random_number < 1 ||
        metadata.random_number > 999
      ) {
        metadata.random_number =
          Math.floor(Math.random() * 999) + 1;
        post.metadata = metadata;
      }

      saveFavourites(favourites);

      // Send searchable information first.
      await sendDiscordMessage(makePostMessage(post));

      // Send no more than three links in each message.
      const links = getLinks(post);

      for (let i = 0; i < links.length; i += 3) {
        const batch = links.slice(i, i + 3);

        const content = batch
          .map((link, index) => `${index + 1}. ${link}`)
          .join('\n');

        await sendDiscordMessage(content);
      }

      // Remove only after every message for this post succeeded.
      favourites.shift();
      saveFavourites(favourites);

      completedCount++;
      previousPostSent = true;

      console.log(
        `Post ${post.id} sent successfully. ${favourites.length} remaining.`
      );
    }
  } catch (error) {
    console.error('Discord sending stopped:', error.message);
    throw error;
  } finally {
    // Preserve completed removals even if a later post fails.
    commitQueueChanges();
  }

  console.log(`Finished. Successfully sent ${completedCount} posts.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
