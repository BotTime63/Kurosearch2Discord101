
import { browser } from '$app/env';
import {
	addFavouritePost,
	getAllFavouritePosts,
	removeFavouritePost,
	replaceAllFavouritePosts,
	type IndexedPost
} from '#lib/indexeddb/idb';
import { SvelteSet } from 'svelte/reactivity';
import { syncFavouriteWithGitHub } from '#lib/github-favourites';

export interface FavouritePostsStore {
	posts: IndexedPost[];
	ids: Set<number>;
}

class FavouritePostsState {
	posts: IndexedPost[];
	ids: SvelteSet<number>;
	loaded = $state(false);

	constructor() {
		this.posts = $state([]);
		this.ids = new SvelteSet();
	}

	async loadIdb() {
		try {
			this.posts = await getAllFavouritePosts();
			this.ids.clear();
			this.posts.forEach((x) => this.ids.add(x.id));
		} finally {
			this.loaded = true;
		}
	}

	async restoreAll(posts: IndexedPost[]) {
		await replaceAllFavouritePosts(posts);
		this.posts = posts;
		this.ids.clear();
		this.posts.forEach((x) => this.ids.add(x.id));
		this.loaded = true;
	}

	toggleFavourite(post: kurosearch.Post) {
		if (this.ids.has(post.id)) {
			// Remove from local favourites.
			this.ids.delete(post.id);
			this.posts.splice(
				this.posts.findIndex((p) => p.id === post.id),
				1
			);
			removeFavouritePost(post.id);

			// Remove from GitHub favourites.
			if (browser) {
				void syncFavouriteWithGitHub('remove', post).catch((error) => {
					console.error('GitHub removal sync failed:', error);
				});
			}
		} else {
			// Add to local favourites.
			const indexedPost: IndexedPost = {
				...$state.snapshot(post),
				indexedAt: new Date()
			};

			this.ids.add(post.id);
			this.posts.push(indexedPost);
			addFavouritePost(indexedPost);

			// Add to GitHub favourites.
			if (browser) {
				void syncFavouriteWithGitHub('add', post).catch((error) => {
					console.error('GitHub addition sync failed:', error);
				});
			}
		}
	}
}

export const favouritePostsStore = new FavouritePostsState();

if (browser) {
	favouritePostsStore.loadIdb().catch((err) => console.error(err));
}
