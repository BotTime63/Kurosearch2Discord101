
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';

const botToken = process.env.DISCORD_BOT_TOKEN;
const channelId = process.env.DISCORD_CHANNEL_ID;

const simulateFailureAfterMetadata =
  process.env.SIMULATE_FAILURE_AFTER_METADATA === 'true';

const dataDirectory = path.join(process.cwd(), 'data');
const dataFile = path.join(dataDirectory, 'favourites.json');
const statusFile = path.join(dataDirectory, 'discord-status.json');

const discordUrl =
  `https://discord.com/api/v10/channels/${channelId}/messages`;

const separator = '--------------------';

function fail(message) {
  throw new Error(message);
}

function loadStatus() {
  if (!fs.existsSync(statusFile)) {
    return {
      status: 'idle',
      queue_count: 0,
      last_attempt_at: null,
      last_success_at: null,
      last_message: 'No Discord send has been recorded yet.',
      failed_post_id: null,
      completed_posts: 0,
      previous_post_completed: false
    };
  }

  return JSON.parse(fs.readFileSync(statusFile, 'utf8'));
}

let status = loadStatus();

if (typeof status.previous_post_completed !== 'boolean') {
  status.previous_post_completed = false;
}

function saveFavourites(favourites) {
  fs.writeFileSync(
    dataFile,
    JSON.stringify(favourites, null, 2) + '\n',
    'utf8'
  );
}

function saveStatus() {
  fs.writeFileSync(
    statusFile,
    JSON.stringify(status, null, 2) + '\n',
    'utf8'
  );
}

function saveState(favourites) {
  status.queue_count = favourites.length;
  saveFavourites(favourites);
  saveStatus();
}

function getLinks(post) {
  const links = [
    ...(Array.isArray(post.links) ? post.links : []),
    ...(post.files && typeof post.files === 'object'
      ? Object.values(post.files)
      : []),
    post.file_url
  ];

  links.unshift(`https://kurosearch.com/post?id=${post.id}`);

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
    `**${metadata.random_number}**`,
    `**${post.id}**`,
    `Title: ${metadata.title || `Kurosearch Post ${post.id}`}`,
    `Score: ${metadata.score ?? 'Unknown'}`
  ];

  if (
    metadata.rating &&
    String(metadata.rating).toLowerCase() !== 'unknown'
  ) {
    lines.push(`Rating: ${metadata.rating}`);
  }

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

    fail(`Discord returned ${response.status}: ${errorText}`);
  }

  fail('Discord rate limit retries exceeded.');
}

function getFingerprint(post, message, links) {
  const content = JSON.stringify({
    id: post.id,
    message,
    links
  });

  return createHash('sha256')
    .update(content)
    .digest('hex');
}

function prepareDelivery(post, message, links) {
  const fingerprint = getFingerprint(post, message, links);
  const existing = post.discord_delivery;

  if (
    !existing ||
    existing.fingerprint !== fingerprint
  ) {
    post.discord_delivery = {
      fingerprint,
      metadata_sent: false,
      sent_links: [],
      separator_sent: false
    };
  }

  const delivery = post.discord_delivery;

  if (!Array.isArray(delivery.sent_links)) {
    delivery.sent_links = [];
  }

  return delivery;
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

  execFileSync('git', [
    'add',
    'data/favourites.json',
    'data/discord-status.json'
  ]);

  const changes = spawnSync('git', [
    'diff',
    '--cached',
    '--quiet'
  ]);

  if (changes.status === 0) {
    console.log('No queue or status changes to commit.');
    return;
  }

  if (changes.status !== 1) {
    fail('Could not check Git changes.');
  }

  execFileSync('git', [
    'commit',
    '-m',
    'Update Discord delivery status and queue'
  ]);

  execFileSync('git', ['push', 'origin', 'HEAD:main']);

  console.log('Updated Discord status and queue on GitHub.');
}

async function main() {
  let favourites = [];

  try {
    if (!botToken || !channelId) {
      fail('Missing Discord bot token or channel ID secret.');
    }

    if (fs.existsSync(dataFile)) {
      favourites = JSON.parse(
        fs.readFileSync(dataFile, 'utf8')
      );
    }

    if (!Array.isArray(favourites)) {
      fail('favourites.json must contain a JSON array.');
    }

    status = {
      ...status,
      status: 'running',
      queue_count: favourites.length,
      last_attempt_at: new Date().toISOString(),
      last_message: 'Discord sending is in progress.',
      failed_post_id: null,
      completed_posts: 0
    };

    saveState(favourites);

    if (favourites.length === 0) {
      status.status = 'success';
      status.last_message = 'No favourites waiting to be sent.';
      saveState(favourites);

      console.log('No favourites waiting to be sent.');
      return;
    }

    console.log(`Found ${favourites.length} queued favourites.`);

    let completedCount = 0;

    while (favourites.length > 0) {
      const post = favourites[0];

      if (!post || !post.id) {
        fail('Found a favourite with a missing post ID.');
      }

      console.log(`Preparing Kurosearch post ${post.id}...`);

      const message = makePostMessage(post);
      const links = getLinks(post);
      const delivery = prepareDelivery(post, message, links);

      // Save the checkpoint structure before sending anything.
      saveState(favourites);

      // Persistent separator checkpoint across workflow runs.
      if (
        status.previous_post_completed &&
        !delivery.separator_sent
      ) {
        await sendDiscordMessage(separator);

        delivery.separator_sent = true;
        saveState(favourites);
      }

      // Send metadata only if Discord has not already accepted it.
      if (!delivery.metadata_sent) {
        await sendDiscordMessage(message);

        delivery.metadata_sent = true;
        saveState(favourites);

        console.log(`Metadata sent for post ${post.id}.`);

        // Controlled test: fail after metadata is safely checkpointed.
        if (simulateFailureAfterMetadata) {
          fail('TEST: Simulated failure after metadata checkpoint.');
        }
      }

      // Send only URLs that have not already succeeded.
      for (const link of links) {
        if (delivery.sent_links.includes(link)) {
          continue;
        }

        await sendDiscordMessage(link);

        delivery.sent_links.push(link);
        saveState(favourites);

        console.log(`URL sent for post ${post.id}.`);
      }

      // All messages succeeded. Remove the favourite.
      favourites.shift();

      completedCount++;

      status.completed_posts = completedCount;
      status.last_success_at = new Date().toISOString();
      status.last_message =
        `Post ${post.id} sent successfully.`;

      status.failed_post_id = null;
      status.previous_post_completed = true;

      saveState(favourites);

      console.log(
        `Post ${post.id} completed. ${favourites.length} remaining.`
      );
    }

    status.status = 'success';
    status.last_message =
      `Successfully sent ${completedCount} favourites.`;

    status.failed_post_id = null;

    saveState(favourites);

    console.log(
      `Finished. Successfully sent ${completedCount} posts.`
    );
  } catch (error) {
    console.error('Discord sending stopped:', error.message);

    status.status = 'failure';
    status.queue_count = favourites.length;
    status.last_message = String(error.message);
    status.completed_posts =
      status.completed_posts || 0;

    if (favourites.length > 0) {
      status.failed_post_id = favourites[0]?.id ?? null;
    }

    saveState(favourites);

    throw error;
  } finally {
    commitQueueChanges();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
