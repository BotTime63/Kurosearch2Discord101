
<script lang="ts">
	import { onMount } from 'svelte';
	import PostImage from '#lib/components/pure/smart-image/PostImage.svelte';
	import { getVideoSources, isLoop } from '#lib/logic/media-utils';
	import { alwaysLoop } from '#lib/store';
	import { seenPostsStore } from '#lib/store/seen-posts.state.svelte';
	import { seenTrackingEnabled } from '#lib/store/post-filter.state.svelte';
	import Gif from '../media-gif/Gif.svelte';
	import Video from '../media-video/Video.svelte';

	interface Props {
		post: kurosearch.Post;
		onfullscreen?: (currentTime?: number) => void;
	}

	let { post, onfullscreen }: Props = $props();

	let mediaElement: HTMLDivElement;
	let isVisible = $state(false);

	onMount(() => {
		const observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					isVisible = entry.isIntersecting && entry.intersectionRatio >= 0.3;
				}
			},
			{ threshold: [0, 0.3] }
		);

		observer.observe(mediaElement);

		return () => observer.disconnect();
	});

	$effect(() => {
		const enabled = seenTrackingEnabled.value;
		const visible = isVisible;
		const alreadySeen = seenPostsStore.ids.has(post.id);

		if (!enabled || !visible || alreadySeen) {
			return;
		}

		const timeout = window.setTimeout(() => {
			seenPostsStore.markSeen(post.id);
		}, 500);

		return () => window.clearTimeout(timeout);
	});
</script>

<div class="seen-tracking-target" bind:this={mediaElement}>
	{#if post.type === 'image'}
		<PostImage {post} {onfullscreen} />
	{:else if post.type === 'video'}
		{@const sources = getVideoSources(post.file_url, post.sample_url, post.preview_url)}
		<Video
			src={sources.animated}
			poster={sources.static}
			width={post.width}
			height={post.height}
			loop={alwaysLoop.value || isLoop(post.tags)}
			{onfullscreen}
		/>
	{:else}
		<Gif {post} {onfullscreen} />
	{/if}
</div>

<style>
	.seen-tracking-target {
		width: 100%;
	}
</style>
