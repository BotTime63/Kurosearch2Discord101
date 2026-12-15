
<script lang="ts">
	import { untrack } from 'svelte';
	import { getPostId } from '#lib/logic/id-utils';
	import { pauseVideo, targetVideo } from '#lib/store/active-video.svelte';
	import FullscreenPost from '../post-fullscreen/FullscreenPost.svelte';
	import MosaicPost from '../post/MosaicPost.svelte';
	import SingleColumnPost from '../post/SingleColumnPost.svelte';
	import { keybindResultsNext, keybindResultsPrev } from '#lib/logic/keybinds/keyboard-utils';
	import { clamp } from '#lib/logic/math';
	import { resultColumns, results } from '#lib/store';
	import { pushState } from '$app/navigation';
	import { favouritePostsStore } from '#lib/store/favourite-posts.state.svelte';
	import { seenPostsStore } from '#lib/store/seen-posts.state.svelte';
	import {
		hideSeenPosts,
		hideFavouritedPosts,
		postFilteringEnabled
	} from '#lib/store/post-filter.state.svelte';

	interface Props {
		onsortfilterupdate?: () => void;
		onendreached: () => void;
	}

	let { onendreached }: Props = $props();

	let focusIndex = $state<number | undefined>(undefined);
	let fullscreenIndex = $state<undefined | number>(undefined);
	let fullscreenCurrentTime = $state<undefined | number>(undefined);

	// Keep a snapshot of seen posts as they enter the current results.
	// Newly viewed posts won't disappear from the list immediately.
	let seenAtResultStart = $state<Set<string>>(new Set());
	const knownPostIds = new Set<string>();

	$effect(() => {
		const posts = results.value.posts;

		if (!seenPostsStore.loaded) return;

		const currentPostIds = new Set(posts.map((post) => post.id));

		// A cleared or replaced result set starts a new filtering snapshot.
		const resultsChanged =
			posts.length === 0 ||
			[...knownPostIds].some((id) => !currentPostIds.has(id));

		if (resultsChanged) {
			knownPostIds.clear();
			seenAtResultStart = new Set(untrack(() => seenPostsStore.ids));
		}

		// Also capture posts added later through pagination.
		for (const post of posts) {
			if (!knownPostIds.has(post.id)) {
				knownPostIds.add(post.id);

				if (untrack(() => seenPostsStore.ids.has(post.id))) {
					seenAtResultStart.add(post.id);
				}
			}
		}
	});

	const displayedPosts = $derived(
		results.value.posts
			.map((post, index) => ({ post, index }))
			.filter(({ post }) => {
				if (!postFilteringEnabled.value) return true;

				if (!seenPostsStore.loaded || !favouritePostsStore.loaded) return true;

				if (hideSeenPosts.value && seenAtResultStart.has(post.id)) return false;
				if (hideFavouritedPosts.value && favouritePostsStore.ids.has(post.id)) return false;

				return true;
			})
	);

	const exitFullscreen = async (originalIndex: number) => {
		fullscreenIndex = undefined;
		fullscreenCurrentTime = undefined;

		const displayedIndex = displayedPosts.findIndex(
			(item) => item.index === originalIndex
		);

		if (displayedIndex !== -1) {
			focusIndex = displayedIndex;
			await focusPost(displayedIndex);
		} else {
			focusIndex = undefined;
		}
	};

	const onfullscreen = (index: number, currentTime?: number) => {
		pauseVideo();
		fullscreenIndex = index;
		fullscreenCurrentTime = currentTime;
	};

	$effect(() => {
		if (fullscreenIndex !== undefined) {
			pushState('', { ...history.state, fullscreen: true });
		} else {
			if (history.state?.fullscreen) {
				history.back();
			}
		}
	});

	const findCurrentPostIndex = () => {
		let element = document.activeElement as HTMLElement | null;

		while (element && !element.classList.contains('post')) {
			element = element.parentElement;
		}

		if (element) {
			const id = element.id;
			return displayedPosts.findIndex(
				({ post }) => getPostId(post.id) === id
			);
		}

		return undefined;
	};

	const nextFocus = () => {
		if (focusIndex === undefined) {
			focusIndex = findCurrentPostIndex();
		}

		return focusIndex == undefined
			? 0
			: clamp(focusIndex + 1, 0, displayedPosts.length - 1);
	};

	const prevFocus = () => {
		if (focusIndex === undefined) {
			focusIndex = findCurrentPostIndex();
		}

		return focusIndex == undefined
			? 0
			: clamp(focusIndex - 1, 0, displayedPosts.length - 1);
	};

	const focusPost = async (index: number) => {
		const item = displayedPosts[index];
		if (!item) return;

		const postElement = document.getElementById(getPostId(item.post.id)) as HTMLElement | null;
		if (!postElement) return;

		postElement.scrollIntoView();
		postElement.focus({ focusVisible: true });

		setTimeout(() => {
			const video = postElement.querySelector('video');
			if (video) {
				targetVideo(video);
			}
		}, 0);
	};
</script>

<svelte:window
	onkeydown={(event) => {
		if (keybindResultsNext(event) && displayedPosts.length > 0) {
			focusIndex = nextFocus();
			focusPost(focusIndex);
		}

		if (keybindResultsPrev(event) && displayedPosts.length > 0) {
			focusIndex = prevFocus();
			focusPost(focusIndex);
		}
	}}
/>

{#if resultColumns.value === 1}
	<ul class="single-column">
		{#each displayedPosts as item (item.post.id)}
			<li>
				<SingleColumnPost
					post={item.post}
					onfullscreen={(currentTime) => onfullscreen(item.index, currentTime)}
				/>
			</li>
		{/each}
	</ul>
{:else}
	<ul class="multi-column" style="--nr-columns: {resultColumns.value}; ">
		{#each displayedPosts as item (item.post.id)}
			<MosaicPost post={item.post} onclick={() => onfullscreen(item.index)} />
		{/each}
	</ul>
{/if}

{#if fullscreenIndex !== undefined}
	<FullscreenPost
		index={fullscreenIndex}
		onclose={exitFullscreen}
		{onendreached}
		startAt={fullscreenCurrentTime}
	/>
{/if}

<style>
	.single-column {
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: var(--grid-gap);

		li {
			container-type: inline-size;
		}
	}

	.multi-column {
		--nr-columns: 1;
		width: 100%;
		display: grid;
		gap: var(--small-gap);
		grid-template-columns: repeat(var(--nr-columns), 1fr);
		grid-auto-rows: calc(min(var(--body-width), 100vw) / 5 / var(--nr-columns));
	}
</style>
