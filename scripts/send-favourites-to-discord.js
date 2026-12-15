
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
const MAX_MEDIA_BYTES = 24 * 1024 * 1024;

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

function isHttpUrl(value) {
  if (typeof value !== 'string') return false;

  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

// Preserve the existing URL queue, including media URLs.
function getLinks(post) {
  const links = [
    ...(Array.isArray(post.links) ? post.links : []),
    ...(post.files && typeof post.files === 'object'
      ? Object.values(post.files)
      : []),
    post.file_url
  ];

  links.unshift(`https://kurosearch.com/post?id=${post.id}`);

  return [...new Set(links.filter(isHttpUrl))];
}

function getMediaVariants(post) {
  const files =
    post.files && typeof post.files === 'object'
      ? post.files
      : {};

  const variants = [
    {
      key: 'main',
      label: 'main',
      url: files.original || post.file_url
    },
    {
      key: 'sample',
      label: 'sample',
      url: files.sample || post.sample_url
    },
    {
      key: 'thumbnail',
      label: 'thumbnail',
      url: files.preview || post.preview_url
    }
  ];

  const seen = new Set();

  return variants.filter((variant) => {
    if (!isHttpUrl(variant.url)) return false;
    if (seen.has(variant.url)) return false;

    seen.add(variant.url);
    return true;
  });
}

function getSpecialLinks(links) {
  let rule34 = null;
  let artistX = null;

  for (const link of links) {
    let hostname;

    try {
      hostname = new URL(link).hostname.toLowerCase();
    } catch {
      continue;
    }

    if (
      !rule34 &&
      (hostname.includes('rule34.xxx') ||
        hostname.includes('rule34.paheal.net'))
    ) {
      rule34 = link;
    }

    if (
      !artistX &&
      (hostname === 'x.com' ||
        hostname.endsWith('.x.com') ||
        hostname === 'twitter.com' ||
        hostname.endsWith('.twitter.com'))
    ) {
      artistX = link;
    }
  }

  return {
    kurosearch: `https://kurosearch.com/post?id=${links.length ? '' : ''}`,
    rule34,
    artistX
  };
}

function makePostMessage(post, links) {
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

  const kurosearchLink =
    `https://kurosearch.com/post?id=${post.id}`;

  const specialLinks = getSpecialLinks(links);

  const lines = [
    `**${metadata.random_number} — ${metadata.title || `Kurosearch Post ${post.id}`}**`,
    '',
    `KuroSearch: ${kurosearchLink}`,
    `Post ID: ${post.id}`,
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

  if (specialLinks.rule34) {
    lines.push(`Rule34: ${specialLinks.rule34}`);
  }

  if (specialLinks.artistX) {
    lines.push(`Artist (X): ${specialLinks.artistX}`);
  }

  let message = lines.join('\n');

  // Keep the message within Discord's content limit.
  if (message.length > 1950) {
    message = message.slice(0, 1940) + '\n…';
  }

  return message;
}

function makeButtons(post, links) {
  const kurosearchLink =
    `https://kurosearch.com/post?id=${post.id}`;

  const specialLinks = getSpecialLinks(links);

  const buttons = [
    {
      type: 2,
      style: 5,
      label: 'KuroSearch',
      url: kurosearchLink
    }
  ];

  if (specialLinks.rule34) {
    buttons.push({
      type: 2,
      style: 5,
      label: 'Rule34',
      url: specialLinks.rule34
    });
  }

  if (specialLinks.artistX) {
    buttons.push({
      type: 2,
      style: 5,
      label: 'Artist (X)',
      url: specialLinks.artistX
    });
  }

  return [
    {
      type: 1,
      components: buttons
    }
  ];
}

function safeSlug(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 35) || 'unknown';
}

function getCharacterSlug(post) {
  const characters = post.metadata?.characters;

  if (!Array.isArray(characters) || characters.length === 0) {
    return 'unknown-character';
  }

  return safeSlug(characters[0]);
}

function getFileExtension(url, contentType) {
  const mimeExtensions = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/avif': 'avif',
    'video/mp4': 'mp4',
    'video/webm': 'webm'
  };

  const mime = String(contentType || '')
    .split(';')[0]
    .trim()
    .toLowerCase();

  if (mimeExtensions[mime]) {
    return mimeExtensions[mime];
  }

  try {
    const extension = path.extname(new URL(url).pathname)
      .replace('.', '')
      .toLowerCase();

    if (/^[a-z0-9]{2,5}$/.test(extension)) {
      return extension;
    }
  } catch {
    // Use the fallback extension below.
  }

  return 'jpg';
}

function makeFilename(post, variant, url, contentType) {
  const extension = getFileExtension(url, contentType);
  const character = getCharacterSlug(post);
  const postId = safeSlug(post.id);

  return `${postId}-${character}-${variant}.${extension}`;
}

async function downloadMedia(url, post, variant) {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(30000),
      headers: {
        'User-Agent': 'KurosearchDiscordBot/1.0'
      }
    });

    if (!response.ok) {
      console.log(
        `Could not download ${variant} for post ${post.id}: HTTP ${response.status}`
      );

      return null;
    }

    const contentType =
      response.headers.get('content-type') || '';

    if (
      !contentType.startsWith('image/') &&
      !contentType.startsWith('video/')
    ) {
      console.log(
        `Skipping ${variant} for post ${post.id}: unsupported content type ${contentType}`
      );

      return null;
    }

    const declaredLength = Number(
      response.headers.get('content-length')
    );

    if (
      Number.isFinite(declaredLength) &&
      declaredLength > MAX_MEDIA_BYTES
    ) {
      console.log(
        `Skipping ${variant} for post ${post.id}: file exceeds the size limit.`
      );

      return null;
    }

    const buffer = Buffer.from(await response.arrayBuffer());

    if (buffer.length === 0 || buffer.length > MAX_MEDIA_BYTES) {
      console.log(
        `Skipping ${variant} for post ${post.id}: empty or oversized file.`
      );

      return null;
    }

    const filename = makeFilename(
      post,
      variant,
      url,
      contentType
    );

    return {
      buffer,
      filename,
      contentType,
      description: `Kurosearch post ${post.id} — ${variant}`
    };
  } catch (error) {
    console.log(
      `Media download failed for post ${post.id} (${variant}): ${error.message}`
    );

    return null;
  }
}

async function sendDiscordPayload(payload, file = null) {
  for (let attempt = 1; attempt <= 6; attempt++) {
    let body;
    const headers = {
      Authorization: `Bot ${botToken}`
    };

    if (file) {
      const form = new FormData();

      form.append('payload_json', JSON.stringify(payload));

      form.append(
        'files[0]',
        new Blob([file.buffer], {
          type: file.contentType
        }),
        file.filename
      );

      body = form;
      // Do not manually set Content-Type.
      // fetch supplies the multipart boundary.
    } else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(payload);
    }

    const response = await fetch(discordUrl, {
      method: 'POST',
      headers,
      body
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

async function sendDiscordMessage(content) {
  if (content.length > 2000) {
    fail('A Discord message exceeded the 2000-character limit.');
  }

  await sendDiscordPayload({
    content,
    allowed_mentions: { parse: [] }
  });
}

async function sendDiscordMessageWithFile(content, file) {
  await sendDiscordPayload(
    {
      content,
      allowed_mentions: { parse: [] },
      attachments: [
        {
          id: 0,
          filename: file.filename,
          description: file.description
        }
      ]
    },
    file
  );
}

async function sendMainPostMessage(post, message, links, heroFile) {
  const payload = {
    content: message,
    allowed_mentions: { parse: [] },
    components: makeButtons(post, links)
  };

  if (heroFile) {
    payload.attachments = [
      {
        id: 0,
        filename: heroFile.filename,
        description: heroFile.description
      }
    ];
  }

  await sendDiscordPayload(payload, heroFile);
}

function getFingerprint(post, message, links, media) {
  const content = JSON.stringify({
    id: post.id,
    message,
    links,
    media
  });

  return createHash('sha256')
    .update(content)
    .digest('hex');
}

function prepareDelivery(post, message, links, media) {
  const fingerprint = getFingerprint(
    post,
    message,
    links,
    media
  );

  const existing = post.discord_delivery;

  if (
    !existing ||
    existing.fingerprint !== fingerprint
  ) {
    // Preserve successfully sent URL messages from the old format.
    const previousLinks =
      Array.isArray(existing?.sent_links)
        ? existing.sent_links
        : [];

    const previousSeparator =
      existing?.separator_sent === true;

    post.discord_delivery = {
      fingerprint,
      metadata_sent: false,
      sent_links: previousLinks,
      separator_sent: previousSeparator,
      sent_media: [],
      skipped_media: [],
      media_prepared: false
    };
  }

  const delivery = post.discord_delivery;

  if (!Array.isArray(delivery.sent_links)) {
    delivery.sent_links = [];
  }

  if (!Array.isArray(delivery.sent_media)) {
    delivery.sent_media = [];
  }

  if (!Array.isArray(delivery.skipped_media)) {
    delivery.skipped_media = [];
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

async function prepareHero(post, media) {
  // Try the original first, then sample, then thumbnail.
  for (const preferredKey of ['main', 'sample', 'thumbnail']) {
    const variant = media.find(
      (item) => item.key === preferredKey
    );

    if (!variant) continue;

    const file = await downloadMedia(
      variant.url,
      post,
      variant.label
    );

    if (file) {
      return {
        variant,
        file
      };
    }
  }

  return null;
}

async function sendRemainingMedia(post, media, delivery, hero) {
  for (const variant of media) {
    if (hero && variant.url === hero.variant.url) {
      continue;
    }

    if (delivery.sent_media.includes(variant.key)) {
      continue;
    }

    if (delivery.skipped_media.includes(variant.key)) {
      continue;
    }

    const file = await downloadMedia(
      variant.url,
      post,
      variant.label
    );

    if (!file) {
      delivery.skipped_media.push(variant.key);
      saveState(currentFavourites);
      continue;
    }

    await sendDiscordMessageWithFile(
      `Post ${post.id} — ${variant.label}`,
      file
    );

    delivery.sent_media.push(variant.key);
    saveState(currentFavourites);

    console.log(
      `Sent ${variant.label} attachment for post ${post.id}.`
    );
  }
}

let currentFavourites = [];

async function main() {
  try {
    if (!botToken || !channelId) {
      fail('Missing Discord bot token or channel ID secret.');
    }

    if (fs.existsSync(dataFile)) {
      currentFavourites = JSON.parse(
        fs.readFileSync(dataFile, 'utf8')
      );
    }

    if (!Array.isArray(currentFavourites)) {
      fail('favourites.json must contain a JSON array.');
    }

    status = {
      ...status,
      status: 'running',
      queue_count: currentFavourites.length,
      last_attempt_at: new Date().toISOString(),
      last_message: 'Discord sending is in progress.',
      failed_post_id: null,
      completed_posts: 0
    };

    saveState(currentFavourites);

    if (currentFavourites.length === 0) {
      status.status = 'success';
      status.last_message = 'No favourites waiting to be sent.';
      saveState(currentFavourites);

      console.log('No favourites waiting to be sent.');
      return;
    }

    console.log(
      `Found ${currentFavourites.length} queued favourites.`
    );

    let completedCount = 0;

    while (currentFavourites.length > 0) {
      const post = currentFavourites[0];

      if (!post || !post.id) {
        fail('Found a favourite with a missing post ID.');
      }

      console.log(`Preparing Kurosearch post ${post.id}...`);

      const links = getLinks(post);
      const media = getMediaVariants(post);
      const message = makePostMessage(post, links);

      const delivery = prepareDelivery(
        post,
        message,
        links,
        media
      );

      // Save checkpoint structure before sending anything.
      saveState(currentFavourites);

      // Preserve the separator between completed posts.
      if (
        status.previous_post_completed &&
        !delivery.separator_sent
      ) {
        await sendDiscordMessage(separator);

        delivery.separator_sent = true;
        saveState(currentFavourites);
      }

      // Download and attach the hero image to the metadata message.
      if (!delivery.metadata_sent) {
        const hero = await prepareHero(post, media);

        await sendMainPostMessage(
          post,
          message,
          links,
          hero?.file || null
        );

        delivery.metadata_sent = true;
        delivery.hero_variant = hero?.variant.key || null;

        saveState(currentFavourites);

        console.log(
          `Main message sent for post ${post.id}.`
        );

        if (simulateFailureAfterMetadata) {
          fail('TEST: Simulated failure after metadata checkpoint.');
        }

        // Send other available media variants as separate messages.
        await sendRemainingMedia(
          post,
          media,
          delivery,
          hero
        );
      } else {
        // Resume media delivery if the main message was already sent.
        let hero = null;

        if (delivery.hero_variant) {
          const heroVariant = media.find(
            (item) => item.key === delivery.hero_variant
          );

          if (heroVariant) {
            hero = {
              variant: heroVariant,
              file: null
            };
          }
        }

        await sendRemainingMedia(
          post,
          media,
          delivery,
          hero
        );
      }

      // Send only URLs that have not already succeeded.
      for (const link of links) {
        if (delivery.sent_links.includes(link)) {
          continue;
        }

        await sendDiscordMessage(link);

        delivery.sent_links.push(link);
        saveState(currentFavourites);

        console.log(`URL sent for post ${post.id}.`);
      }

      // All messages succeeded. Remove the favourite.
      currentFavourites.shift();

      completedCount++;

      status.completed_posts = completedCount;
      status.last_success_at = new Date().toISOString();
      status.last_message =
        `Post ${post.id} sent successfully.`;

      status.failed_post_id = null;
      status.previous_post_completed = true;

      saveState(currentFavourites);

      console.log(
        `Post ${post.id} completed. ${currentFavourites.length} remaining.`
      );
    }

    status.status = 'success';
    status.last_message =
      `Successfully sent ${completedCount} favourites.`;

    status.failed_post_id = null;

    saveState(currentFavourites);

    console.log(
      `Finished. Successfully sent ${completedCount} posts.`
    );
  } catch (error) {
    console.error('Discord sending stopped:', error.message);

    status.status = 'failure';
    status.queue_count = currentFavourites.length;
    status.last_message = String(error.message);
    status.completed_posts =
      status.completed_posts || 0;

    if (currentFavourites.length > 0) {
      status.failed_post_id =
        currentFavourites[0]?.id ?? null;
    }

    saveState(currentFavourites);

    throw error;
  } finally {
    commitQueueChanges();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
