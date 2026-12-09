
import { getSourcesForPost } from '#lib/logic/svelte/sources.svelte';

let githubToken: string | null = null;

type FavouriteOperation = 'add' | 'remove';

type FavouritePost = Pick<
  kurosearch.Post,
  | 'id'
  | 'file_url'
  | 'sample_url'
  | 'preview_url'
  | 'source'
  | 'score'
  | 'rating'
  | 'tags'
>;

export async function syncFavouriteWithGitHub(
  operation: FavouriteOperation,
  post: FavouritePost
): Promise<boolean> {
  // Ask for a GitHub token once per browser session.
  if (!githubToken) {
    const enteredToken = window.prompt(
      'Enter your GitHub fine-grained Personal Access Token to sync Kurosearch favourites:'
    );

    if (!enteredToken?.trim()) {
      return false;
    }

    githubToken = enteredToken.trim();
  }

  // Build the Links URLs displayed by Kurosearch.
  const links = getSourcesForPost(post).map((link) => link.toString());

  // Always use the official Kurosearch website for post links.
  links[0] = `https://kurosearch.com/post?id=${post.id}`;

  // Collect the three Files URLs.
  const files = {
    original: post.file_url,
    sample: post.sample_url,
    preview: post.preview_url
  };

  // Organize useful post information for Discord.
  const tags = post.tags ?? [];

  const artists = tags
    .filter((tag) => tag.type === 'artist')
    .map((tag) => tag.name)
    .slice(0, 5);

  const characters = tags
    .filter((tag) => tag.type === 'character')
    .map((tag) => tag.name)
    .slice(0, 5);

  const copyrights = tags
    .filter((tag) => tag.type === 'copyright')
    .map((tag) => tag.name)
    .slice(0, 5);

  const generalTags = tags
    .filter((tag) => tag.type === 'tag' || tag.type === 'general')
    .map((tag) => tag.name)
    .slice(0, 8);

  const metadata = {
    title:
      [...copyrights, ...characters].join(' · ') ||
      `Kurosearch Post ${post.id}`,
    score: post.score,
    rating: post.rating,
    artists,
    characters,
    copyrights,
    tags: generalTags
  };

  const response = await fetch(
    'https://api.github.com/repos/BotTime63/Kurosearch2Discord101/actions/workflows/update-favourites.yml/dispatches',
    {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${githubToken}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        ref: 'main',
        inputs: {
          operation,
          post_id: String(post.id),
          file_url: post.file_url,
          links_json: JSON.stringify(links),
          files_json: JSON.stringify(files),
          metadata_json: JSON.stringify(metadata)
        }
      })
    }
  );

  if (response.status === 204) {
    console.log(
      `GitHub favourites sync requested: ${operation} post ${post.id}`
    );
    return true;
  }

  const errorMessage = await response.text();

  // Clear an invalid or expired token so it can be entered again.
  if (response.status === 401 || response.status === 403) {
    githubToken = null;
  }

  console.error(
    'GitHub favourites sync failed:',
    response.status,
    errorMessage
  );

  window.alert(
    `GitHub favourites sync failed (${response.status}). Your local favourite was still changed. Please check your GitHub token and try again.`
  );

  return false;
}
