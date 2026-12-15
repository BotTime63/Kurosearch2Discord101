
import { browser } from '$app/env';
import {
	addSeenPost,
	clearSeenPosts,
	getAllSeenPostIds
} from '#lib/indexeddb/idb';
import { SvelteSet } from 'svelte/reactivity';

class SeenPostsState {
	ids: SvelteSet<number>;
	loaded = $state(false);

	constructor() {
		this.ids = new SvelteSet();
	}

	async loadIdb() {
		if (!browser) {
			return;
		}

		try {
			const ids = await getAllSeenPostIds();

			this.ids.clear();

			for (const id of ids) {
				this.ids.add(id);
			}

			this.loaded = true;
		} catch (error) {
			console.error('Failed to load seen posts:', error);
		}
	}

	markSeen(id: number) {
		if (!browser || !this.loaded || this.ids.has(id)) {
			return;
		}

		this.ids.add(id);
		addSeenPost(id);
	}

	async clearAll() {
		if (!browser) {
			return;
		}

		try {
			await clearSeenPosts();
			this.ids.clear();
		} catch (error) {
			console.error('Failed to clear seen posts:', error);
		}
	}
}

export const seenPostsStore = new SeenPostsState();
