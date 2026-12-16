
<script lang="ts">
	import LayoutMobile from '#lib/components/kurosearch/layout-mobile/LayoutMobile.svelte';
	import { keybindsVideo, keybindSearch } from '#lib/logic/keybinds/keyboard-utils';
	import { getFirstPage } from '#lib/logic/search.svelte';
	import { onMount } from 'svelte';
	import LynxMain from './LynxMain.svelte';
	import { pageNavigationEnabled, results } from '#lib/store';
	import ResultHeader from '#lib/components/kurosearch/results/ResultHeader.svelte';
	import KurosearchTitle from '#lib/components/kurosearch/kurosearch-title/KurosearchTitle.svelte';
	import ResultsPaged from '#lib/components/kurosearch/results/ResultsPaged.svelte';
	import ResultsInfinite from '#lib/components/kurosearch/results/ResultsInfinite.svelte';
	import CreateSupertagDialog from '#lib/components/kurosearch/dialog-create-supertag/CreateSupertagDialog.svelte';
	import GitHubTokenDialog from '#lib/components/kurosearch/dialog-github-token/GitHubTokenDialog.svelte';
	import Searchbar from '#lib/components/kurosearch/searchbar/Searchbar.svelte';
	import ActiveTagList from '#lib/components/kurosearch/tag-list/ActiveTagList.svelte';
	import TextButton from '#lib/components/pure/button-text/TextButton.svelte';
	import Checkbox from '#lib/components/pure/checkbox/Checkbox.svelte';
	import ConfirmDialog from '#lib/components/kurosearch/dialog-confirm/ConfirmDialog.svelte';
	import { activateSuggestion, fetchCombinedSuggestions } from '#lib/logic/suggestions.svelte';
	import Loading from '#lib/components/kurosearch/loading/Loading.svelte';

	import { favouritePostsStore } from '#lib/store/favourite-posts.state.svelte';
	import { seenPostsStore } from '#lib/store/seen-posts.state.svelte';

	import {
		hideSeenPosts,
		hideFavouritedPosts,
		seenTrackingEnabled,
		postFilteringEnabled
	} from '#lib/store/post-filter.state.svelte';

	import {
		triggerDiscordSend,
		syncFavouriteWithGitHub
	} from '#lib/github-favourites';

	type DiscordStatus = {
		status: 'idle' | 'running' | 'success' | 'failure';
		queue_count: number;
		last_attempt_at: string | null;
		last_success_at: string | null;
		last_message: string;
		failed_post_id: number | null;
		completed_posts: number;
	};

	const defaultDiscordStatus: DiscordStatus = {
		status: 'idle',
		queue_count: 0,
		last_attempt_at: null,
		last_success_at: null,
		last_message: 'No Discord send has been recorded yet.',
		failed_post_id: null,
		completed_posts: 0
	};

	let discordStatus = $state<DiscordStatus>(defaultDiscordStatus);
	let discordStatusLoaded = $state(false);

	let showCreateSupertagDialog = $state(false);
	let showClearSeenDialog = $state(false);
	let actionBusy = $state(false);
	let actionMessage = $state('');

	const discordStatusUrl =
		'https://raw.githubusercontent.com/BotTime63/Kurosearch2Discord101/main/data/discord-status.json';

	const refreshDiscordStatus = async () => {
		try {
			const response = await fetch(
				`${discordStatusUrl}?t=${Date.now()}`,
				{ cache: 'no-store' }
			);

			if (!response.ok) {
				throw new Error(`GitHub returned ${response.status}`);
			}

			const data = await response.json();

			discordStatus = {
				...defaultDiscordStatus,
				...data
			};

			discordStatusLoaded = true;
		} catch (error) {
			console.error('Could not load Discord status:', error);
		}
	};

	const formatTimestamp = (value: string | null) => {
		if (!value) return 'Never';

		const date = new Date(value);

		if (Number.isNaN(date.getTime())) return 'Unknown';

		return date.toLocaleString();
	};

	const oncreateSupertag = () => {
		showCreateSupertagDialog = true;
	};

	const sendToDiscord = async () => {
		if (actionBusy) return;

		actionBusy = true;
		actionMessage = '';

		try {
			const success = await triggerDiscordSend();

			actionMessage = success
				? 'Discord send workflow started.'
				: 'Discord send could not be started.';

			if (success) {
				discordStatus.status = 'running';
				discordStatus.last_message = 'Discord sending was manually triggered.';
				void refreshDiscordStatus();
			}
		} catch (error) {
			console.error('Discord send failed:', error);
			actionMessage = 'Discord send failed. Check the console for details.';
		} finally {
			actionBusy = false;
		}
	};

	const syncAllFavourites = async () => {
		if (actionBusy) return;

		const posts = favouritePostsStore.posts;

		if (posts.length === 0) {
			actionMessage = 'You have no favourites to sync.';
			return;
		}

		actionBusy = true;
		actionMessage = '';

		try {
			let synced = 0;

			for (const post of posts) {
				const success = await syncFavouriteWithGitHub('add', post);

				if (success) {
					synced++;
				}
			}

			actionMessage = `${synced} of ${posts.length} favourites synced to GitHub.`;
		} catch (error) {
			console.error('GitHub favourites sync failed:', error);
			actionMessage = 'GitHub sync failed. Check the console for details.';
		} finally {
			actionBusy = false;
		}
	};

	const onkeydown = (event: KeyboardEvent) => {
		if (keybindSearch(event)) {
			getFirstPage();
		} else {
			keybindsVideo(event);
		}
	};

	onMount(() => {
		if (results.value.postCount === 0) {
			getFirstPage();
		}

		void refreshDiscordStatus();

		const interval = window.setInterval(() => {
			void refreshDiscordStatus();
		}, 60_000);

		return () => window.clearInterval(interval);
	});
</script>

<svelte:head>
	<title>kurosearch - Rule34 Hentai</title>
	<meta
		name="description"
		content="Simple and powerful Rule34/Hentai browsing site with a focus on simplicity and user experience. Supports excluding tags, sorting and filtering."
	/>
	<link rel="canonical" href="https://kurosearch.com" />
</svelte:head>

<svelte:window {onkeydown} />

<LayoutMobile>
	<GitHubTokenDialog />

	<LynxMain />
	<KurosearchTitle />

	<search aria-label="Manage Tags and Search">
		<Searchbar fetchSuggestions={fetchCombinedSuggestions} onpick={activateSuggestion} />

		<div class="search-actions">
			<TextButton
				id="btn-search"
				title="Search with the tags above"
				class="mixin-accent"
				onclick={getFirstPage}
			>
				<Loading loading={results.value.loading}>Search</Loading>
			</TextButton>

			<button
				class="quick-action"
				type="button"
				title="Send favourites to Discord now"
				aria-label="Send favourites to Discord now"
				disabled={actionBusy}
				onclick={sendToDiscord}
			>
				<span class="codicon codicon-send" aria-hidden="true"></span>
			</button>

			<button
				class="quick-action"
				type="button"
				title="Sync favourites to GitHub"
				aria-label="Sync favourites to GitHub"
				disabled={actionBusy}
				onclick={syncAllFavourites}
			>
				<span class="codicon codicon-sync" aria-hidden="true"></span>
			</button>
		</div>

		<div class="browsing-controls">
			<div class="browsing-controls-heading">
				<div>
					<strong class="browsing-controls-title">Browsing Controls</strong>
					<p class="browsing-controls-subtitle">Customize what appears in your feed.</p>
				</div>
				<span class="controls-icon codicon codicon-sliders" aria-hidden="true"></span>
			</div>

			<div class="browsing-toggle-list">
				<div class="toggle-card toggle-filtering">
					<Checkbox
						id="main-post-filtering"
						bind:checked={postFilteringEnabled.value}
					>
						Enable Post Filtering
					</Checkbox>
				</div>

				<div class="toggle-card toggle-seen">
					<Checkbox
						id="main-hide-seen"
						bind:checked={hideSeenPosts.value}
					>
						Hide Seen Posts
					</Checkbox>
				</div>

				<div class="toggle-card toggle-favourited">
					<Checkbox
						id="main-hide-favourited"
						bind:checked={hideFavouritedPosts.value}
					>
						Hide Favourited Posts
					</Checkbox>
				</div>

				<div class="toggle-card toggle-tracking">
					<Checkbox
						id="main-seen-tracking"
						bind:checked={seenTrackingEnabled.value}
					>
						Track Seen Posts
					</Checkbox>
				</div>
			</div>

			<button
				class="clear-seen-button"
				type="button"
				title="Permanently clear your seen-post history"
				onclick={() => (showClearSeenDialog = true)}
			>
				<span class="codicon codicon-trash" aria-hidden="true"></span>
				Clear Seen History
			</button>
		</div>

		{#if actionMessage}
			<p class="action-message" aria-live="polite">{actionMessage}</p>
		{/if}

		<div class="discord-status" aria-live="polite">
			<div class="discord-status-heading">
				<strong>Discord queue</strong>

				{#if discordStatus.status === 'running'}
					<span class="status-label status-running">Sending</span>
				{:else if discordStatus.status === 'success'}
					<span class="status-label status-success">Success</span>
				{:else if discordStatus.status === 'failure'}
					<span class="status-label status-failure">Failed</span>
				{:else}
					<span class="status-label">Idle</span>
				{/if}
			</div>

			{#if discordStatusLoaded}
				<p>
					<strong>{discordStatus.queue_count}</strong>
					favourites waiting
				</p>

				<p>
					Last successful send:
					<strong>{formatTimestamp(discordStatus.last_success_at)}</strong>
				</p>

				{#if discordStatus.failed_post_id}
					<p>
						Failed post:
						<strong>{discordStatus.failed_post_id}</strong>
					</p>
				{/if}

				<p class="discord-status-message">
					{discordStatus.last_message}
				</p>
			{:else}
				<p class="discord-status-message">Loading Discord status...</p>
			{/if}
		</div>

		<ActiveTagList {oncreateSupertag} />
		<CreateSupertagDialog bind:open={showCreateSupertagDialog} />
	</search>

	<section id="results" aria-live="polite">
		<ResultHeader />
		{#if pageNavigationEnabled.value}
			<ResultsPaged />
		{:else}
			<ResultsInfinite />
		{/if}
	</section>
</LayoutMobile>

<ConfirmDialog
	bind:open={showClearSeenDialog}
	title="Clear Seen History"
	warning="This will permanently clear your saved seen-post history on this device and request that the GitHub backup be cleared too. Are you sure?"
	labelConfirm="Yes, clear history"
	labelCancel="Cancel"
	onconfirm={() => seenPostsStore.clearAll()}
/>

<style>
	:global(main) {
		display: flex;
		flex-direction: column;
		gap: var(--grid-gap);
		min-width: 0;
	}

	#results {
		display: flex;
		flex-direction: column;
		gap: var(--small-gap);
		min-width: 0;
		width: 100%;
	}

	search {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--grid-gap);
		width: 100%;
		min-width: 0;
		box-sizing: border-box;
		padding-inline: clamp(10px, 3vw, 16px);
	}

	.search-actions {
		display: flex;
		align-items: stretch;
		justify-content: center;
		gap: 10px;
		width: 100%;
		max-width: 560px;
	}

	.search-actions :global(#btn-search) {
		flex: 1;
		min-width: 0;
		min-height: 44px;
	}

	.quick-action {
		display: flex;
		flex: 0 0 44px;
		align-items: center;
		justify-content: center;
		width: 44px;
		min-width: 44px;
		height: 44px;
		min-height: 44px;
		padding: 0;
		border: 1px solid var(--background-2);
		border-radius: var(--border-radius-small);
		background: var(--background-1);
		color: var(--text);
		font-size: 18px;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		transition: background 0.15s ease, transform 0.1s ease;
	}

	.quick-action:active:not(:disabled) {
		transform: scale(0.96);
		background: var(--background-2);
	}

	.quick-action:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.quick-action:focus-visible,
	.clear-seen-button:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.browsing-controls {
		width: 100%;
		max-width: 560px;
		box-sizing: border-box;
		padding: 14px;
		border: 1px solid var(--background-2);
		border-radius: var(--border-radius-large);
		background: var(--background-1);
		box-shadow: 0 4px 14px rgb(0 0 0 / 8%);
	}

	.browsing-controls-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 14px;
	}

	.browsing-controls-title {
		display: block;
		font-size: var(--text-size-large);
	}

	.browsing-controls-subtitle {
		margin: 4px 0 0;
		color: var(--text);
		opacity: 0.65;
		font-size: var(--text-size-small);
	}

	.controls-icon {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 36px;
		flex-shrink: 0;
		border-radius: 10px;
		background: var(--background-2);
		font-size: 17px;
	}

	.browsing-toggle-list {
		display: flex;
		flex-direction: column;
		gap: 9px;
		margin-bottom: 13px;
	}

	.toggle-card {
		padding: 11px 12px;
		border: 1px solid transparent;
		border-radius: 10px;
		transition: filter 0.15s ease, border-color 0.15s ease;
	}

	.toggle-card:hover {
		filter: brightness(1.08);
	}

	.toggle-filtering {
		background: rgb(100 116 139 / 13%);
		border-color: rgb(100 116 139 / 30%);
	}

	.toggle-seen {
		background: rgb(139 92 246 / 13%);
		border-color: rgb(139 92 246 / 35%);
	}

	.toggle-favourited {
		background: rgb(236 72 153 / 12%);
		border-color: rgb(236 72 153 / 32%);
	}

	.toggle-tracking {
		background: rgb(34 197 94 / 12%);
		border-color: rgb(34 197 94 / 32%);
	}

	.clear-seen-button {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 9px;
		width: 100%;
		min-height: 44px;
		padding: 10px 14px;
		border: 1px solid rgb(239 68 68 / 45%);
		border-radius: 10px;
		background: rgb(239 68 68 / 12%);
		color: #ef6464;
		font: inherit;
		font-size: var(--text-size-small);
		font-weight: 650;
		cursor: pointer;
		transition: background 0.15s ease, transform 0.1s ease;
		-webkit-tap-highlight-color: transparent;
	}

	.clear-seen-button:hover {
		background: rgb(239 68 68 / 20%);
	}

	.clear-seen-button:active {
		transform: scale(0.985);
	}

	.action-message {
		width: 100%;
		max-width: 560px;
		box-sizing: border-box;
		margin: 0;
		padding: 8px 10px;
		border-radius: var(--border-radius-small);
		background: var(--background-1);
		font-size: var(--text-size-small);
		line-height: 1.5;
		text-align: center;
		overflow-wrap: anywhere;
	}

	.discord-status {
		width: 100%;
		max-width: 560px;
		min-width: 0;
		box-sizing: border-box;
		padding: 12px;
		border: 1px solid var(--background-2);
		border-radius: var(--border-radius-large);
		background: var(--background-1);
		font-size: var(--text-size-small);
		line-height: 1.5;
	}

	.discord-status-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		margin-bottom: 8px;
	}

	.discord-status-heading strong {
		font-size: var(--text-size-large);
	}

	.discord-status p {
		margin: 6px 0;
		overflow-wrap: anywhere;
	}

	.discord-status p strong {
		overflow-wrap: anywhere;
	}

	.status-label {
		flex-shrink: 0;
		padding: 4px 9px;
		border-radius: var(--border-radius-full);
		background: var(--background-2);
		font-size: 0.85em;
		font-weight: 600;
	}

	.status-running {
		color: var(--accent);
	}

	.status-success {
		color: #299b55;
	}

	.status-failure {
		color: #d34b4b;
	}

	.discord-status-message {
		padding-top: 6px;
		border-top: 1px solid var(--background-2);
		opacity: 0.8;
	}

	search :global(input) {
		font-size: 16px;
	}

	@media (max-width: 480px) {
		:global(main) {
			gap: 14px;
		}

		search {
			gap: 12px;
			padding-inline: 10px;
		}

		.search-actions {
			gap: 8px;
		}

		.browsing-controls {
			padding: 12px;
		}

		.toggle-card {
			padding: 12px 10px;
		}

		.discord-status {
			padding: 11px;
		}

		#results {
			gap: 8px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.quick-action,
		.toggle-card,
		.clear-seen-button {
			transition: none;
		}
	}
</style>
