
import { browser } from '$app/env';
import {
	addSeenPost,
	clearSeenPosts,
	getAllSeenPostIds
} from '#lib/indexeddb/idb';
import {
	hasGitHubToken,
	syncSeenPostsWithGitHub
} from '#lib/github-favourites';
import { SvelteSet } from 'svelte/reactivity';

const PENDING_STORAGE_KEY = 'kurosearch_pending_seen_posts';
const BATCH_SIZE = 25;
const SYNC_DELAY = 15000;

const GITHUB_SEEN_POSTS_URL =
	'https://raw.githubusercontent.com/BotTime63/Kurosearch2Discord101/main/data/seen-posts.json';

class SeenPostsState {
	ids: SvelteSet<number>;
	loaded = $state(false);

	private pendingIds: number[] = [];
	private syncTimer: ReturnType<typeof setTimeout> | undefined;
	private syncInProgress = false;

	constructor() {
		this.ids = new SvelteSet();
	}

	private savePendingIds() {
		if (!browser) return;

		localStorage.setItem(
			PENDING_STORAGE_KEY,
			JSON.stringify(this.pendingIds)
		);
	}

	private loadPendingIds() {
		if (!browser) return;

		try {
			const saved = localStorage.getItem(PENDING_STORAGE_KEY);

			if (!saved) return;

			const parsed: unknown = JSON.parse(saved);

			if (Array.isArray(parsed)) {
				this.pendingIds = [
					...new Set(
						parsed.filter(
							(id): id is number =>
								Number.isSafeInteger(id) && id > 0
						)
					)
				];
			}
		} catch (error) {
			console.error('Failed to load pending seen posts:', error);
		}
	}

	private async restoreFromGitHub() {
		try {
			const response = await fetch(GITHUB_SEEN_POSTS_URL, {
				cache: 'no-store'
			});

			if (!response.ok) {
				throw new Error(
					`GitHub restore failed with status ${response.status}`
				);
			}

			const data: unknown = await response.json();

			if (
				typeof data !== 'object' ||
				data === null ||
				!('seen_post_ids' in data) ||
				!Array.isArray(data.seen_post_ids)
			) {
				throw new Error('Invalid seen-post backup format.');
			}

			const remoteIds = [
				...new Set(
					data.seen_post_ids.filter(
						(id): id is number =>
							Number.isSafeInteger(id) && id > 0
					)
				)
			];

			for (const id of remoteIds) {
				if (!this.ids.has(id)) {
					this.ids.add(id);
					await addSeenPost(id);
				}
			}

			console.log(
				`Restored ${remoteIds.length} seen-post IDs from GitHub.`
			);
		} catch (error) {
			console.error('Failed to restore seen posts from GitHub:', error);
		}
	}

	private scheduleSync(delay = SYNC_DELAY) {
		if (!browser || !hasGitHubToken() || this.pendingIds.length === 0) {
			return;
		}

		if (this.syncTimer) clearTimeout(this.syncTimer);

		this.syncTimer = setTimeout(() => {
			this.syncTimer = undefined;
			void this.syncPending();
		}, delay);
	}

	private async syncPending() {
		if (
			!browser ||
			this.syncInProgress ||
			!hasGitHubToken() ||
			this.pendingIds.length === 0
		) {
			return;
		}

		this.syncInProgress = true;

		const batch = this.pendingIds.slice(0, 50);

		try {
			const success = await syncSeenPostsWithGitHub('add', batch);

			if (success) {
				const sentIds = new Set(batch);

				this.pendingIds = this.pendingIds.filter(
					(id) => !sentIds.has(id)
				);

				this.savePendingIds();

				if (this.pendingIds.length > 0) {
					this.scheduleSync(1000);
				}
			}
		} catch (error) {
			console.error('Failed to sync seen posts with GitHub:', error);
		} finally {
			this.syncInProgress = false;
		}
	}

	async loadIdb() {
		if (!browser) return;

		try {
			const ids = await getAllSeenPostIds();

			this.ids.clear();

			for (const id of ids) {
				this.ids.add(id);
			}

			this.loadPendingIds();
			this.loaded = true;

			await this.restoreFromGitHub();

			this.scheduleSync();
		} catch (error) {
			console.error('Failed to load seen posts:', error);
		}
	}

	markSeen(id: number) {
		if (!browser || !this.loaded || this.ids.has(id)) return;

		this.ids.add(id);
		void addSeenPost(id);

		if (!this.pendingIds.includes(id)) {
			this.pendingIds.push(id);
			this.savePendingIds();
		}

		if (this.pendingIds.length >= BATCH_SIZE) {
			this.scheduleSync(0);
		} else {
			this.scheduleSync();
		}
	}

	async clearAll() {
		if (!browser) return;

		try {
			if (this.syncTimer) {
				clearTimeout(this.syncTimer);
				this.syncTimer = undefined;
			}

			await clearSeenPosts();

			this.ids.clear();
			this.pendingIds = [];
			this.savePendingIds();
		} catch (error) {
			console.error('Failed to clear seen posts:', error);
		}
	}
}

export const seenPostsStore = new SeenPostsState();
