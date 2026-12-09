
<script lang="ts" module>
	import { resolve } from '$app/paths';
	import CodiconLink from '#lib/components/pure/icon-link/CodiconLink.svelte';
</script>

<CodiconLink title="Documentation" href={resolve('/help')} icon="codicon codicon-book" />

<style>
	:global(a) {
		min-width: 44px;
		min-height: 44px;
		box-sizing: border-box;
	}
</style>
