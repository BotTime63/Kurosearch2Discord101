
<script lang="ts" module>
	import { resolve } from '$app/paths';
	import IconLink from '#lib/components/pure/icon-link/IconLink.svelte';
</script>

<IconLink title="Settings" href={resolve('/preferences')}>
	<i class="codicon codicon-settings-gear"></i>
</IconLink>

<style>
	:global(a) {
		min-width: 44px;
		min-height: 44px;
		box-sizing: border-box;
	}

	@media not (prefers-reduced-motion) {
		i {
			transition: transform 0.5s ease-out;
		}

		:global(:hover) > i {
			transform: rotate(180deg);
		}
	}
</style>
