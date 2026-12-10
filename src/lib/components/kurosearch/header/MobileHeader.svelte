
<script lang="ts" module>
	import LinkKofi from './LinkKofi.svelte';
	import LinkSearch from './LinkSearch.svelte';
	import AccountLink from '../link-account/AccountLink.svelte';
	import DiscordLink from '../link-discord/DiscordLink.svelte';
	import LinkHelp from './LinkHelp.svelte';
	import LinkSettings from './LinkSettings.svelte';
	import LinkSelect from './LinkSelect.svelte';
</script>

<script lang="ts">
	import { onMount } from 'svelte';

	const REFRESH_STATE_KEY = 'kurosearch-mobile-refresh-state';

	interface RefreshState {
		scrollY: number;
		searchTerm: string;
	}

	const refreshPage = () => {
		const searchInput = document.getElementById('searchbar') as HTMLInputElement | null;

		const state: RefreshState = {
			scrollY: window.scrollY,
			searchTerm: searchInput?.value ?? ''
		};

		sessionStorage.setItem(REFRESH_STATE_KEY, JSON.stringify(state));

		window.location.reload();
	};

	onMount(() => {
		const savedState = sessionStorage.getItem(REFRESH_STATE_KEY);

		if (!savedState) {
			return;
		}

		sessionStorage.removeItem(REFRESH_STATE_KEY);

		try {
			const state = JSON.parse(savedState) as RefreshState;

			const searchInput = document.getElementById('searchbar') as HTMLInputElement | null;

			if (searchInput && typeof state.searchTerm === 'string') {
				searchInput.value = state.searchTerm;
				searchInput.dispatchEvent(new Event('input', { bubbles: true }));
			}

			if (typeof state.scrollY === 'number' && Number.isFinite(state.scrollY)) {
				requestAnimationFrame(() => {
					window.scrollTo(0, Math.max(0, state.scrollY));
				});
			}
		} catch (error) {
			console.warn('Could not restore refresh state:', error);
		}
	});
</script>

<header>
	<nav aria-label="Main navigation">
		<LinkKofi />
		<DiscordLink />
		<LinkHelp />

		<button
			type="button"
			class="refresh-button"
			title="Refresh Kurosearch"
			aria-label="Refresh Kurosearch"
			onclick={refreshPage}
		>
			<i class="codicon codicon-refresh"></i>
		</button>

		<div></div>

		<LinkSearch />
		<LinkSelect />
		<LinkSettings />
		<AccountLink />
	</nav>
</header>

<style>
	header {
		display: flex;
		width: 100%;
		max-width: var(--body-width);
		min-width: 0;
		box-sizing: border-box;
		padding: var(--grid-gap);
		gap: 8px;
		margin-inline: auto;
		align-items: center;
	}

	nav {
		display: contents;
	}

	div {
		flex-grow: 1;
		min-width: 0;
	}

	.refresh-button {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: 32px;
		height: 32px;
		padding: 0;
		border: none;
		border-radius: var(--border-radius-small);
		background-color: var(--background-1);
		color: inherit;
		font-size: 18px;
		cursor: pointer;
	}

	.refresh-button:hover {
		background-color: var(--background-2);
	}

	.refresh-button:active {
		transform: scale(0.94);
	}
</style>
