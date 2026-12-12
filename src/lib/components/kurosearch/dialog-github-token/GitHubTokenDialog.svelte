
<script lang="ts">
	import { onMount } from 'svelte';
	import Dialog from '#lib/components/pure/dialog/Dialog.svelte';
	import TextInput from '#lib/components/pure/input-text/TextInput.svelte';
	import TextButton from '#lib/components/pure/button-text/TextButton.svelte';
	import {
		saveGitHubToken,
		hasGitHubToken
	} from '#lib/github-favourites';

	let showDialog = $state(false);
	let githubTokenInput = $state('');
	let message = $state('');

	onMount(() => {
		showDialog = !hasGitHubToken();
	});

	function handleSave() {
		if (!githubTokenInput.trim()) {
			message = 'Please enter your GitHub token first.';
			return;
		}

		saveGitHubToken(githubTokenInput);
		githubTokenInput = '';
		message = '';
		showDialog = false;
	}
</script>

<Dialog bind:open={showDialog}>
	<div class="token-dialog">
		<h2>GitHub Token Required</h2>

		<p>
			Enter your GitHub Personal Access Token to enable
			favourites syncing and Discord features.
		</p>

		<form onsubmit={(event) => {
			event.preventDefault();
			handleSave();
		}}>
			<TextInput
				bind:value={githubTokenInput}
				type="password"
				name="password"
				autocomplete="current-password"
				placeholder="Enter GitHub Personal Access Token"
				class="mixin-outline"
			/>

			{#if message}
				<p class="error">{message}</p>
			{/if}

			<TextButton
				title="Save GitHub token and continue"
				class="mixin-accent"
				onclick={handleSave}
			>
				Save & Continue
			</TextButton>
		</form>

		<p class="note">
			Your token is saved on this device.
		</p>
	</div>
</Dialog>

<style>
	.token-dialog {
		display: flex;
		flex-direction: column;
		gap: var(--grid-gap);
		min-width: min(300px, calc(100vw - 64px));
	}

	h2 {
		margin: 0;
	}

	p {
		margin: 0;
	}

	form {
		display: flex;
		flex-direction: column;
		gap: var(--grid-gap);
	}

	.error {
		color: var(--color-error, #e44);
	}

	.note {
		font-size: 0.85em;
		opacity: 0.7;
	}
</style>
