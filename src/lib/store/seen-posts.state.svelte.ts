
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
const PENDING_CLEAR_KEY = 'kurosearch_pending_seen_posts_clear';
const BATCH_SIZE = 25;
const SYNC_DELAY = 15000;

const GITHUB_SEEN_POSTS_URL =
	'https://raw.githubusercontent.com/BotTime63/Kurosearch2Discord101/main/data/seen-posts.json';

class SeenPostsState {
	ids: SvelteSet<number>;
	sessionStartIds: SvelteSet<number>;
	loaded = $state(false);

	private pendingIds: number[] = [];
	private syncTimer: ReturnType<typeof setTimeout> | undefined;
	private syncInProgress = false;

	constructor() {
		this.ids = new SvelteSet();
		this.sessionStartIds = new SvelteSet();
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

	private async fetchRemoteIds(): Promise<number[] | null> {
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

			return [
				...new Set(
					data.seen_post_ids.filter(
						(id): id is number =>
							Number.isSafeInteger(id) && id > 0
					)
				)
			];
		} catch (error) {
			console.error('Failed to retrieve seen posts from GitHub:', error);
			return null;
		}
	}

	private async restoreFromGitHub() {
		const remoteIds = await this.fetchRemoteIds();

		if (!remoteIds) return;

		for (const id of remoteIds) {
			if (!this.ids.has(id)) {
				this.ids.add(id);
				await addSeenPost(id);
			}
		}

		console.log(`Restored ${remoteIds.length} seen-post IDs from GitHub.`);
	}

	private async processPendingClear(): Promise<boolean> {
		if (!browser) return false;

		const pendingClear =
			localStorage.getItem(PENDING_CLEAR_KEY) === 'true';

		if (!pendingClear) return false;

		if (hasGitHubToken()) {
			await syncSeenPostsWithGitHub('clear');
		}

		const remoteIds = await this.fetchRemoteIds();

		if (remoteIds && remoteIds.length === 0) {
			localStorage.removeItem(PENDING_CLEAR_KEY);
			console.log('GitHub seen-post history is now cleared.');
			return false;
		}

		console.warn(
			'GitHub seen-post history is still awaiting clearance. Old history will not be restored.'
		);

		return true;
	}

	private scheduleSync(delay = SYNC_DELAY) {
		if (
			!browser ||
			!hasGitHubToken() ||
			this.pendingIds.length === 0 ||
			localStorage.getItem(PENDING_CLEAR_KEY) === 'true'
		) {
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
			this.pendingIds.length === 0 ||
			localStorage.getItem(PENDING_CLEAR_KEY) === 'true'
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

			const clearStillPending = await this.processPendingClear();

			if (!clearStillPending) {
				await this.restoreFromGitHub();
			}

			// Freeze the history that existed when this app session began.
			// New views update ids, but never enter this snapshot.
			this.sessionStartIds.clear();

			for (const id of this.ids) {
				this.sessionStartIds.add(id);
			}

			// The store is ready only after local and remote history
			// have been loaded and the session snapshot has been created.
			this.loaded = true;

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

			localStorage.setItem(PENDING_CLEAR_KEY, 'true');

			await clearSeenPosts();

			this.ids.clear();
			this.sessionStartIds.clear();
			this.pendingIds = [];
			this.savePendingIds();

			if (hasGitHubToken()) {
				await syncSeenPostsWithGitHub('clear');
			}
		} catch (error) {
			console.error('Failed to clear seen posts:', error);
		}
	}
}

export const seenPostsStore = new SeenPostsState();
