
<script lang="ts">
	import SingleColumnPost from '#lib/components/kurosearch/post/SingleColumnPost.svelte';
	import SimpleTag from '#lib/components/kurosearch/tag-simple/SimpleTag.svelte';
	import PageGeneric from '#lib/components/pure/page-generic/PageGeneric.svelte';
	import Preference from '#lib/components/pure/preference/Preference.svelte';
	import Select from '#lib/components/pure/select/Select.svelte';
	import Checkbox from '#lib/components/pure/checkbox/Checkbox.svelte';
	import TextButton from '#lib/components/pure/button-text/TextButton.svelte';
	import ConfirmDialog from '#lib/components/kurosearch/dialog-confirm/ConfirmDialog.svelte';

	import { favouritePostsStore } from '#lib/store/favourite-posts.state.svelte';
	import { seenPostsStore } from '#lib/store/seen-posts.state.svelte';

	import {
		hideSeenPosts,
		hideFavouritedPosts,
		seenTrackingEnabled,
		postFilteringEnabled
	} from '#lib/store/post-filter.state.svelte';

	import {
		computeFavourteTags as computeFavouriteTags,
		TAG_FILTER_OPTIONS,
		TAG_LIMIT_OPTIONS,
		TAG_SORT_OPTIONS,
		type FavouriteTagLimit,
		type FavouriteTagSort,
		type TagTypeFilter
	} from './favourite-tags';

	import { activeTags } from '#lib/store';
	import { addOrReplace, removeByName } from '#lib/logic/array-ops';

	import {
		triggerDiscordSend,
		syncFavouriteWithGitHub
	} from '#lib/github-favourites';

	let tagFilter = $state<TagTypeFilter>('all');
	let tagSort = $state<FavouriteTagSort>('count');
	let tagLimit = $state<FavouriteTagLimit>('20');

	let actionBusy = $state(false);
	let actionMessage = $state('');
	let showClearSeenDialog = $state(false);

	let message = $derived.by(() => {
		if (favouritePostsStore.ids.size == 0) {
			return "You haven't got any favourites yet";
		} else if (favouritePostsStore.ids.size === 1) {
			return 'You have exactly one favourite post';
		} else {
			return `You have ${favouritePostsStore.ids.size} favourite posts`;
		}
	});

	const favouriteTags = $derived(
		computeFavouriteTags(favouritePostsStore.posts, tagFilter, tagSort, tagLimit)
	);

	async function sendToDiscord() {
		if (actionBusy) return;

		actionBusy = true;
		actionMessage = 'Starting Discord workflow...';

		try {
			const success = await triggerDiscordSend();

			actionMessage = success
				? 'Discord workflow started. Check GitHub Actions for its progress.'
				: 'Discord workflow was not started.';
		} catch (error) {
			console.error(error);
			actionMessage = 'Could not start the Discord workflow.';
		} finally {
			actionBusy = false;
		}
	}

	async function syncAllFavourites() {
		if (actionBusy) return;

		if (favouritePostsStore.posts.length === 0) {
			actionMessage = 'There are no local favourites to sync.';
			return;
		}

		actionBusy = true;
		let successCount = 0;
		let failedCount = 0;

		try {
			for (const post of favouritePostsStore.posts) {
				actionMessage = `Syncing post ${post.id}...`;

				const success = await syncFavouriteWithGitHub('add', post);

				if (success) {
					successCount++;
				} else {
					failedCount++;
				}
			}

			actionMessage =
				`Sync requests submitted: ${successCount} successful, ` +
				`${failedCount} failed. GitHub Actions will process them.`;
		} catch (error) {
			console.error(error);
			actionMessage = 'The favourites sync encountered an error.';
		} finally {
			actionBusy = false;
		}
	}
</script>

<svelte:head>
	<title>kurosearch - Favourites</title>
	<meta name="description" content="Your favourite posts." />
</svelte:head>

<PageGeneric title="Favourites">
	<Preference title="Info" description={message}></Preference>

	<Preference
		title="Quick Actions"
		description="Quickly sync your favourites, send queued posts to Discord, and manage seen posts."
	>
		<div class="quick-actions">
			<button
				class="quick-button discord-button"
				onclick={sendToDiscord}
				disabled={actionBusy}
			>
				<span class="button-title">Send to Discord now</span>
				<span class="button-description">Send queued favourites to your Discord channel.</span>
			</button>

			<button
				class="quick-button sync-button"
				onclick={syncAllFavourites}
				disabled={actionBusy}
			>
				<span class="button-title">Sync favourites to GitHub</span>
				<span class="button-description">Upload your local favourites to the GitHub queue.</span>
			</button>
		</div>

		<div class="seen-controls">
			<h3>Seen Posts & Filtering</h3>

			<p class="seen-description">
				Control which posts appear in your search results and manage your viewing history.
			</p>

			<div class="seen-toggle-list">
				<Checkbox
					id="favourites-post-filtering"
					bind:checked={postFilteringEnabled.value}
				>
					Enable Post Filtering
				</Checkbox>

				<Checkbox
					id="favourites-hide-seen"
					bind:checked={hideSeenPosts.value}
				>
					Hide Seen Posts
				</Checkbox>

				<Checkbox
					id="favourites-hide-favourited"
					bind:checked={hideFavouritedPosts.value}
				>
					Hide Favourited Posts
				</Checkbox>

				<Checkbox
					id="favourites-seen-tracking"
					bind:checked={seenTrackingEnabled.value}
				>
					Track Seen Posts
				</Checkbox>
			</div>

			<TextButton
				title="Clear seen history"
				class="mixin-secondary"
				onclick={() => {
					showClearSeenDialog = true;
				}}
			>
				Clear Seen History
			</TextButton>
		</div>

		{#if actionMessage}
			<p class="action-message" aria-live="polite">{actionMessage}</p>
		{/if}
	</Preference>

	<Preference
		title="Discord & GitHub"
		description="Manage your saved favourites and send your queue to Discord."
	>
		<div class="actions">
			<button onclick={sendToDiscord} disabled={actionBusy}>
				Send to Discord now
			</button>

			<button onclick={syncAllFavourites} disabled={actionBusy}>
				Sync favourites to GitHub
			</button>
		</div>
	</Preference>

	{#if favouritePostsStore.posts.length > 0}
		<Preference title="Tags" description="Browse tags that appear on your favourite posts.">
			<div class="row">
				<label>
					Filter Tags
					<Select options={TAG_FILTER_OPTIONS} bind:value={tagFilter} id="fav-tag-filter" />
				</label>

				<label>
					Order Tags
					<Select options={TAG_SORT_OPTIONS} bind:value={tagSort} id="fav-tag-order" />
				</label>

				<label>
					Limit Tags
					<Select options={TAG_LIMIT_OPTIONS} bind:value={tagLimit} id="fav-tag-limit" />
				</label>

				{#if tagSort === 'ratio'}
					<div class="entry">
						Ratio
						<math>
							<mi>ratio</mi>
							<mo>=</mo>
							<mfrac>
								<mi>Nr favourites with tag</mi>
								<mi>Nr posts with tag</mi>
							</mfrac>
						</math>
					</div>
				{/if}
			</div>

			<ol class="tags">
				{#each favouriteTags as tag}
					{@const active = activeTags.value.some((t) => t.name === tag.name)}
					<SimpleTag
						{tag}
						{active}
						onclick={() => {
							if (active) {
								removeByName(activeTags.value, tag.name);
							} else {
								addOrReplace(activeTags.value, { ...tag, modifier: '+' });
							}
						}}
						topLevel
					/>
				{/each}
			</ol>
		</Preference>

		<Preference title="Posts" description="All your favourite posts are listed here.">
			<ol class="single-column">
				{#each favouritePostsStore.posts as post (post.id)}
					{#if
						!postFilteringEnabled.value ||
						!hideSeenPosts.value ||
						!seenPostsStore.sessionStartIds.has(post.id)
					}
						<SingleColumnPost {post} onfullscreen={() => {}} />
					{/if}
				{/each}
			</ol>
		</Preference>
	{/if}
</PageGeneric>

<ConfirmDialog
	bind:open={showClearSeenDialog}
	title="Clear Seen History"
	warning="This will permanently clear your saved seen-post history on this device and request that the GitHub backup be cleared too. Are you sure?"
	labelConfirm="Yes, clear history"
	labelCancel="Cancel"
	onconfirm={() => seenPostsStore.clearAll()}
/>

<style>
	.quick-actions {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
		gap: var(--grid-gap);
	}

	.quick-button {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		justify-content: center;
		gap: 0.5rem;
		min-height: 100px;
		padding: 1.1rem 1.25rem;
		border: 2px solid var(--background-2);
		border-radius: var(--border-radius-small);
		background: var(--background-2);
		color: var(--text);
		text-align: left;
		cursor: pointer;
		transition:
			filter 0.15s ease,
			transform 0.15s ease;
	}

	.quick-button:hover:not(:disabled) {
		filter: brightness(1.12);
		transform: translateY(-2px);
	}

	.quick-button:focus-visible {
		outline: 3px solid var(--text-highlight);
		outline-offset: 3px;
	}

	.discord-button {
		border-color: var(--text-highlight);
	}

	.sync-button {
		border-color: var(--background-2);
	}

	.button-title {
		font-size: 1.1rem;
		font-weight: 700;
	}

	.button-description {
		font-size: 0.9rem;
		opacity: 0.8;
	}

	.quick-button:disabled {
		opacity: 0.5;
		cursor: wait;
		transform: none;
	}

	.seen-controls {
		margin-block-start: var(--grid-gap);
		padding: 1rem;
		border: 1px solid var(--background-2);
		border-radius: var(--border-radius-small);
	}

	.seen-controls h3 {
		margin: 0;
		font-size: 1.05rem;
	}

	.seen-description {
		margin-block: 0.5rem 1rem;
		opacity: 0.8;
	}

	.seen-toggle-list {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		margin-block-end: 1rem;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--grid-gap);
	}

	.actions button {
		padding: 0.65rem 1rem;
		border: 1px solid var(--background-2);
		border-radius: var(--border-radius-small);
		background: var(--background-2);
		color: var(--text);
		cursor: pointer;
	}

	.actions button:disabled {
		opacity: 0.5;
		cursor: wait;
	}

	.action-message {
		margin-block-start: var(--small-gap);
		color: var(--text-highlight);
	}

	.tags {
		margin-block-start: var(--small-gap);
		display: flex;
		flex-wrap: wrap;
		gap: var(--small-gap);
	}

	.single-column {
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: var(--grid-gap);
	}

	label,
	.entry {
		color: var(--text-highlight);
		display: inline-flex;
		flex-direction: column;
		gap: var(--small-gap);
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--grid-gap);
	}

	math {
		color: var(--text);
	}
</style>
