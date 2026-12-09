
let githubToken: string | null = null;

type FavouriteOperation = 'add' | 'remove';

export async function syncFavouriteWithGitHub(
	operation: FavouriteOperation,
	post: Pick<kurosearch.Post, 'id' | 'file_url'>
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
					file_url: post.file_url
				}
			})
		}
	);

	if (response.status === 204) {
		console.log(`GitHub favourites sync requested: ${operation} post ${post.id}`);
		return true;
	}

	const errorMessage = await response.text();

	// Clear an invalid or expired token so it can be entered again.
	if (response.status === 401 || response.status === 403) {
		githubToken = null;
	}

	console.error('GitHub favourites sync failed:', response.status, errorMessage);

	window.alert(
		`GitHub favourites sync failed (${response.status}). Your local favourite was still changed. Please check your GitHub token and try again.`
	);

	return false;
}
