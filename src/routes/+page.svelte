
<script lang="ts">
	import LayoutMobile from '#lib/components/kurosearch/layout-mobile/LayoutMobile.svelte';
	import { keybindsVideo } from '#lib/logic/keybinds/keyboard-utils';
	import { getFirstPage } from '#lib/logic/search.svelte';
	import { onMount } from 'svelte';
	import LynxMain from './LynxMain.svelte';
	import { pageNavigationEnabled, results } from '#lib/store';
	import ResultHeader from '#lib/components/kurosearch/results/ResultHeader.svelte';
	import KurosearchTitle from '#lib/components/kurosearch/kurosearch-title/KurosearchTitle.svelte';
	import ResultsPaged from '#lib/components/kurosearch/results/ResultsPaged.svelte';
	import ResultsInfinite from '#lib/components/kurosearch/results/ResultsInfinite.svelte';
	import CreateSupertagDialog from '#lib/components/kurosearch/dialog-create-supertag/CreateSupertagDialog.svelte';
	import Searchbar from '#lib/components/kurosearch/searchbar/Searchbar.svelte';
	import ActiveTagList from '#lib/components/kurosearch/tag-list/ActiveTagList.svelte';
	import TextButton from '#lib/components/pure/button-text/TextButton.svelte';
	import { keybindSearch } from '#lib/logic/keybinds/keyboard-utils';
	import { activateSuggestion, fetchCombinedSuggestions } from '#lib/logic/suggestions.svelte';
	import Loading from '#lib/components/kurosearch/loading/Loading.svelte';

	import { favouritePostsStore } from '#lib/store/favourite-posts.state.svelte';
	import {
		triggerDiscordSend,
		syncFavouriteWithGitHub
	} from '#lib/github-favourites';

	let showCreateSupertagDialog = $state(false);
	let actionBusy = $state(false);
	let actionMessage = $state('');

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

		{#if actionMessage}
			<p class="action-message" aria-live="polite">{actionMessage}</p>
		{/if}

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

<style>
	:global(main) {
		display: flex;
		flex-direction: column;
		gap: var(--grid-gap);
	}

	#results {
		display: flex;
		flex-direction: column;
		gap: var(--small-gap);
	}

	search {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--grid-gap);
		padding-inline: var(--small-gap);
	}

	.search-actions {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--small-gap);
	}

	.quick-action {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 36px;
		border-radius: var(--border-radius-small);
		background: var(--background-1);
		color: var(--text-color);
		font-size: 17px;
		cursor: pointer;
		transition: background 0.15s ease;
	}

	.quick-action:hover:not(:disabled) {
		background: var(--background-2);
	}

	.quick-action:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.quick-action:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.action-message {
		margin: 0;
		font-size: var(--text-size-small);
		text-align: center;
		opacity: 0.8;
	}
</style>
