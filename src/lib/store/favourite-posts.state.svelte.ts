
import { browser } from '$app/env';
import {
	addFavouritePost,
	getAllFavouritePosts,
	removeFavouritePost,
	replaceAllFavouritePosts,
	type IndexedPost
} from '#lib/indexeddb/idb';
import { SvelteSet } from 'svelte/reactivity';
import {
	syncFavouriteWithGitHub,
	uploadFavouritePostsToGitHub,
	refreshFavouritePostsFromGitHub,
	clearFavouritePostsOnGitHub
} from '#lib/github-favourites';

export interface FavouritePostsStore {
	posts: IndexedPost[];
	ids: Set<number>;
}

class FavouritePostsState {
	posts: IndexedPost[];
	ids: SvelteSet<number>;
	loaded = $state(false);

	// Prevent Refresh from overwriting local changes that have not
	// yet been confirmed on GitHub.
	private localChangesPending = false;

	constructor() {
		this.posts = $state([]);
		this.ids = new SvelteSet();
	}

	async loadIdb() {
		try {
			this.posts = await getAllFavouritePosts();
			this.ids.clear();
			this.posts.forEach((post) => this.ids.add(post.id));
		} finally {
			this.loaded = true;
		}
	}

	async restoreAll(posts: IndexedPost[]) {
		await replaceAllFavouritePosts(posts);
		this.posts = posts;
		this.ids.clear();
		this.posts.forEach((post) => this.ids.add(post.id));
		this.loaded = true;
	}

	toggleFavourite(post: kurosearch.Post) {
		this.localChangesPending = true;

		if (this.ids.has(post.id)) {
			this.ids.delete(post.id);

			const index = this.posts.findIndex((item) => item.id === post.id);

			if (index !== -1) {
				this.posts.splice(index, 1);
			}

			void removeFavouritePost(post.id);

			if (browser) {
				void syncFavouriteWithGitHub('remove', post).catch((error) => {
					console.error('GitHub removal sync failed:', error);
				});
			}
		} else {
			const indexedPost: IndexedPost = {
				...$state.snapshot(post),
				indexedAt: new Date()
			};

			this.ids.add(post.id);
			this.posts.push(indexedPost);
			void addFavouritePost(indexedPost);

			if (browser) {
				void syncFavouriteWithGitHub('add', post).catch((error) => {
					console.error('GitHub addition sync failed:', error);
				});
			}
		}
	}

	async uploadAllToGitHub(): Promise<boolean> {
		if (!browser || !this.loaded) return false;

		const success = await uploadFavouritePostsToGitHub(
			$state.snapshot(this.posts)
		);

		// A successful response means GitHub accepted the workflow.
		// Keep local changes pending until Refresh confirms the remote data.
		return success;
	}

	async refreshFromGitHub(): Promise<boolean> {
		if (!browser || !this.loaded) return false;

		const remotePosts = await refreshFavouritePostsFromGitHub();

		if (!remotePosts) return false;

		const localIds = [...this.ids].sort((a, b) => a - b);
		const remoteIds = remotePosts.map((post) => post.id).sort((a, b) => a - b);

		if (
			this.localChangesPending &&
			JSON.stringify(localIds) !== JSON.stringify(remoteIds)
		) {
			window.alert(
				'Your local favourites differ from GitHub. Upload your favourites first, then Refresh after the GitHub workflow finishes.'
			);
			return false;
		}

		const indexedPosts = remotePosts.map(
			(post) =>
				({
					...post,
					indexedAt: new Date()
				}) as IndexedPost
		);

		await this.restoreAll(indexedPosts);
		this.localChangesPending = false;

		return true;
	}

	async clearAll(): Promise<boolean> {
		if (!browser || !this.loaded) return false;

		const confirmed = window.confirm(
			'Clear all personal favourites from this device and GitHub? This will not delete your Discord delivery queue.'
		);

		if (!confirmed) return false;

		const success = await clearFavouritePostsOnGitHub();

		if (!success) return false;

		await this.restoreAll([]);
		this.localChangesPending = true;

		window.alert(
			'The GitHub clear workflow was accepted. Your local favourites have been cleared. Refresh after the workflow finishes to confirm.'
		);

		return true;
	}
}

export const favouritePostsStore = new FavouritePostsState();

if (browser) {
	favouritePostsStore.loadIdb().catch((error) => console.error(error));
}
