
import { getSourcesForPost } from '#lib/logic/svelte/sources.svelte';

let githubToken: string | null = null;

const TOKEN_STORAGE_KEY = 'kurosearch_github_token';

type FavouriteOperation = 'add' | 'remove';
type SeenPostsOperation = 'add' | 'clear';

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

export function saveGitHubToken(token: string): void {
	const cleanedToken = token.trim();

	if (!cleanedToken) return;

	githubToken = cleanedToken;
	localStorage.setItem(TOKEN_STORAGE_KEY, cleanedToken);
	sessionStorage.removeItem(TOKEN_STORAGE_KEY);
}

export function clearGitHubToken(): void {
	githubToken = null;
	localStorage.removeItem(TOKEN_STORAGE_KEY);
	sessionStorage.removeItem(TOKEN_STORAGE_KEY);
}

export function hasGitHubToken(): boolean {
	return Boolean(
		githubToken ||
			localStorage.getItem(TOKEN_STORAGE_KEY) ||
			sessionStorage.getItem(TOKEN_STORAGE_KEY)
	);
}

async function getGitHubToken(): Promise<string | null> {
	if (githubToken) return githubToken;

	const savedToken = localStorage.getItem(TOKEN_STORAGE_KEY);

	if (savedToken) {
		githubToken = savedToken;
		return githubToken;
	}

	// Migrate a token saved by the previous sessionStorage implementation.
	const sessionToken = sessionStorage.getItem(TOKEN_STORAGE_KEY);

	if (sessionToken) {
		saveGitHubToken(sessionToken);
		return githubToken;
	}

	return null;
}

async function dispatchWorkflow(
	workflow: string,
	inputs: Record<string, string> = {}
): Promise<boolean> {
	const token = await getGitHubToken();

	if (!token) {
		window.alert('Please save your GitHub token in Preferences before syncing.');
		return false;
	}

	const response = await fetch(
		`https://api.github.com/repos/BotTime63/Kurosearch2Discord101/actions/workflows/${workflow}/dispatches`,
		{
			method: 'POST',
			headers: {
				Accept: 'application/vnd.github+json',
				Authorization: `Bearer ${token}`,
				'X-GitHub-Api-Version': '2022-11-28',
				'Content-Type': 'application/json'
			},
			body: JSON.stringify({
				ref: 'main',
				inputs
			})
		}
	);

	if (response.status === 204) return true;

	const errorMessage = await response.text();

	if (response.status === 401 || response.status === 403) {
		clearGitHubToken();
	}

	console.error(
		`GitHub workflow ${workflow} failed:`,
		response.status,
		errorMessage
	);

	window.alert(
		`GitHub request failed (${response.status}). Check your GitHub token permissions.`
	);

	return false;
}

export async function triggerDiscordSend(): Promise<boolean> {
	return dispatchWorkflow('send-favourites-to-discord.yml');
}

export async function syncFavouriteWithGitHub(
	operation: FavouriteOperation,
	post: FavouritePost
): Promise<boolean> {
	const links = getSourcesForPost(post).map((link) => link.toString());

	links[0] = `https://kurosearch.com/post?id=${post.id}`;

	const files = {
		original: post.file_url,
		sample: post.sample_url,
		preview: post.preview_url
	};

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

	const success = await dispatchWorkflow('update-favourites.yml', {
		operation,
		post_id: String(post.id),
		file_url: post.file_url,
		links_json: JSON.stringify(links),
		files_json: JSON.stringify(files),
		metadata_json: JSON.stringify(metadata)
	});

	if (!success) {
		console.error(`Could not sync favourite post ${post.id}.`);

		window.alert(
			`Could not sync post ${post.id} with GitHub. Your local favourite was still changed.`
		);
	}

	return success;
}

export async function syncSeenPostsWithGitHub(
	operation: SeenPostsOperation,
	ids: number[] = []
): Promise<boolean> {
	return dispatchWorkflow('update-seen-posts.yml', {
		operation,
		post_ids_json: JSON.stringify(ids)
	});
}
