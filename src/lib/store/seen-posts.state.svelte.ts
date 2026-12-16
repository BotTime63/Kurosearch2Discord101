
<script lang="ts" module>
	const THEME_OPTIONS = Object.freeze({
		'crimson dark': 'Dark',
		'crimson light': 'Light',
		'hotpink light': 'Bubblegum',
		'hotpink dark': 'Dark Bubblegum',
		'crimson coffee': 'Coffee',
		'green rule34': 'Classic Rule34',
		'white dark': 'Monochrome Dark',
		'black light': 'Monochrome Light',
		'purple purple': 'Purple',
		'lynx dark': 'Lynx'
	});
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import ConfirmDialog from '#lib/components/kurosearch/dialog-confirm/ConfirmDialog.svelte';
	import NumberInput from '#lib/components/pure/input-number/NumberInput.svelte';
	import IconButton from '#lib/components/pure/button-icon/IconButton.svelte';
	import Checkbox from '#lib/components/pure/checkbox/Checkbox.svelte';
	import FlexRow from '#lib/components/pure/flex-row/FlexRow.svelte';
	import TextInput from '#lib/components/pure/input-text/TextInput.svelte';
	import PageGeneric from '#lib/components/pure/page-generic/PageGeneric.svelte';
	import Preference from '#lib/components/pure/preference/Preference.svelte';
	import Select from '#lib/components/pure/select/Select.svelte';
	import TextButton from '#lib/components/pure/button-text/TextButton.svelte';
	import { ALL_BLOCKING_GROUPS } from '#lib/logic/blocking-group-data';
	import {
		activeSupertags,
		activeTags,
		alwaysLoop,
		autoplayFullscreenDelay,
		autoplayFullscreenEnabled,
		blockedContent,
		cookiesAccepted,
		dataSaver,
		gifPreloadEnabled,
		highResolutionEnabled,
		pageNavigationEnabled,
		resultColumns,
		results,
		tagsShortcut,
		theme,
		wideLayoutEnabled
	} from '#lib/store';
	import { semiPersistentStorage } from '#lib/store/generic/storage-semi.svelte';
	import {
		saveGitHubToken,
		clearGitHubToken,
		hasGitHubToken
	} from '#lib/github-favourites';
	import {
		hideSeenPosts,
		hideFavouritedPosts,
		seenTrackingEnabled,
		postFilteringEnabled
	} from '#lib/store/post-filter.state.svelte';
	import { seenPostsStore } from '#lib/store/seen-posts.state.svelte';
	import { favouritePostsStore } from '#lib/store/favourite-posts.state.svelte';

	let showResetDialog = $state(false);
	let showClearSeenDialog = $state(false);
	let showClearFavouritesDialog = $state(false);

	let githubTokenInput = $state('');
	let githubTokenSaved = $state(false);
	let githubTokenMessage = $state('');

	let backupBusy = $state(false);
	let seenBackupMessage = $state('');
	let favouritesBackupMessage = $state('');

	onMount(() => {
		githubTokenSaved = hasGitHubToken();
	});

	function handleSaveGitHubToken() {
		if (!githubTokenInput.trim()) {
			githubTokenMessage = 'Please enter your GitHub token first.';
			return;
		}

		saveGitHubToken(githubTokenInput);
		githubTokenInput = '';
		githubTokenSaved = true;
		githubTokenMessage = 'GitHub token saved on this device.';
	}

	function handleRemoveGitHubToken() {
		clearGitHubToken();
		githubTokenInput = '';
		githubTokenSaved = false;
		githubTokenMessage = 'GitHub token removed from this device.';
	}

	async function handleSeenUpload() {
		if (backupBusy) return;
		if (!hasGitHubToken()) {
			seenBackupMessage = 'Save your GitHub token first.';
			return;
		}

		backupBusy = true;
		seenBackupMessage = 'Uploading Seen Posts...';

		try {
			const success = await seenPostsStore.uploadAllToGitHub();
			seenBackupMessage = success
				? 'GitHub accepted the upload. Refresh after the workflow finishes to confirm.'
				: 'Upload could not be started. Check your GitHub token and try again.';
		} catch (error) {
			console.error(error);
			seenBackupMessage = 'Seen Posts upload failed.';
		} finally {
			backupBusy = false;
		}
	}

	async function handleSeenRefresh() {
		if (backupBusy) return;

		backupBusy = true;
		seenBackupMessage = 'Refreshing Seen Posts from GitHub...';

		try {
			const success = await seenPostsStore.refreshFromGitHub();
			seenBackupMessage = success
				? 'Seen Posts refreshed from GitHub.'
				: 'Refresh was not completed. Check for pending local changes or try again.';
		} catch (error) {
			console.error(error);
			seenBackupMessage = 'Seen Posts refresh failed.';
		} finally {
			backupBusy = false;
		}
	}

	async function handleSeenClear() {
		if (backupBusy) return;

		backupBusy = true;
		seenBackupMessage = 'Clearing Seen Posts...';

		try {
			const success = await seenPostsStore.clearAll();
			seenBackupMessage = success
				? 'Local Seen Posts history cleared. GitHub clearance will be retried if it is still pending.'
				: 'Clear operation could not be completed. Try again.';
		} catch (error) {
			console.error(error);
			seenBackupMessage = 'Seen Posts clear failed.';
		} finally {
			backupBusy = false;
		}
	}

	async function handleFavouritesUpload() {
		if (backupBusy) return;
		if (!hasGitHubToken()) {
			favouritesBackupMessage = 'Save your GitHub token first.';
			return;
		}

		backupBusy = true;
		favouritesBackupMessage = 'Uploading Favourited Posts...';

		try {
			const success = await favouritePostsStore.uploadAllToGitHub();
			favouritesBackupMessage = success
				? 'GitHub accepted the upload. Refresh after the workflow finishes to confirm.'
				: 'Upload could not be started. Check your GitHub token and try again.';
		} catch (error) {
			console.error(error);
			favouritesBackupMessage = 'Favourited Posts upload failed.';
		} finally {
			backupBusy = false;
		}
	}

	async function handleFavouritesRefresh() {
		if (backupBusy) return;

		backupBusy = true;
		favouritesBackupMessage = 'Refreshing Favourited Posts from GitHub...';

		try {
			const success = await favouritePostsStore.refreshFromGitHub();
			favouritesBackupMessage = success
				? 'Favourited Posts refreshed from GitHub.'
				: 'Refresh was not completed. Check for pending local changes or try again.';
		} catch (error) {
			console.error(error);
			favouritesBackupMessage = 'Favourited Posts refresh failed.';
		} finally {
			backupBusy = false;
		}
	}

	async function handleFavouritesClear() {
		if (backupBusy) return;

		backupBusy = true;
		favouritesBackupMessage = 'Clearing Favourited Posts...';

		try {
			const success = await favouritePostsStore.clearAll();
			favouritesBackupMessage = success
				? 'GitHub accepted the clear operation. Refresh after the workflow finishes to confirm.'
				: 'Clear operation was not completed.';
		} catch (error) {
			console.error(error);
			favouritesBackupMessage = 'Favourited Posts clear failed.';
		} finally {
			backupBusy = false;
		}
	}

	const reset = () => {
		theme.reset();
		semiPersistentStorage.localStorageEnabled = false;
		blockedContent.reset();
		alwaysLoop.reset();
		resultColumns.reset();
		cookiesAccepted.reset();
		highResolutionEnabled.reset();
		wideLayoutEnabled.reset();
		gifPreloadEnabled.reset();
		pageNavigationEnabled.reset();
		autoplayFullscreenEnabled.reset();
		autoplayFullscreenDelay.reset();
		dataSaver.reset();
		tagsShortcut.reset();

		hideSeenPosts.reset();
		hideFavouritedPosts.reset();
		seenTrackingEnabled.reset();
		postFilteringEnabled.reset();
	};

	let searchTerm = $state('');

	const checkDisplay = (preferenceName: string): boolean => {
		if (searchTerm.trim() === '') {
			return true;
		}
		return preferenceName.toLowerCase().includes(searchTerm.toLowerCase());
	};
</script>

<svelte:head>
	<title>kurosearch - Preferences</title>
	<meta
		name="description"
		content="Customize your kurosearch browsing experience however you like."
	/>
</svelte:head>

<PageGeneric title="Preferences">
	<Preference title="Search" description="Search for preferences by name.">
		<FlexRow>
			<TextInput
				bind:value={searchTerm}
				placeholder="Enter preference name"
				class="mixin-outline"
			/>
			{#if searchTerm.trim() !== ''}
				<IconButton
					class="mixin-invisible"
					onclick={() => {
						searchTerm = '';
					}}
				>
					<i class="codicon codicon-close"></i>
				</IconButton>
			{/if}
		</FlexRow>
	</Preference>

	<Preference
		title="GitHub Personal Access Token"
		display={checkDisplay('GitHub Personal Access Token')}
		description="Save your GitHub token on this device so you don't need to enter it every time you sync favourites or send them to Discord."
	>
		<TextInput
			bind:value={githubTokenInput}
			type="password"
			name="password"
			autocomplete="current-password"
			placeholder="Enter GitHub Personal Access Token"
			class="mixin-outline"
		/>

		<FlexRow>
			<TextButton
				title="Save GitHub token"
				class="mixin-accent"
				onclick={handleSaveGitHubToken}
			>
				Save Token
			</TextButton>

			{#if githubTokenSaved}
				<TextButton
					title="Remove GitHub token"
					class="mixin-secondary"
					onclick={handleRemoveGitHubToken}
				>
					Remove Token
				</TextButton>
			{/if}
		</FlexRow>

		{#if githubTokenSaved}
			<p><i class="codicon codicon-check"></i> A GitHub token is saved on this device.</p>
		{:else}
			<p>No GitHub token is currently saved.</p>
		{/if}

		{#if githubTokenMessage}
			<p>{githubTokenMessage}</p>
		{/if}
	</Preference>

	<Preference
		title="Theme"
		display={checkDisplay('Theme')}
		description="Change the look of the app."
	>
		<Select bind:value={theme.value} options={THEME_OPTIONS} />
	</Preference>

	<Preference
		title="Save Tags & Posts"
		display={checkDisplay('Save Tags & Posts')}
		description="Save active tags and posts between sessions. Note: This does not work well if you use multipe tabs frequently."
	>
		<Checkbox
			id="checkbox-localstorage-enabled"
			bind:checked={semiPersistentStorage.localStorageEnabled}>Save</Checkbox
		>
		<FlexRow>
			<TextButton title="Reset Posts" class="mixin-secondary" onclick={() => results.reset()}>
				Reset Posts
			</TextButton>
			<TextButton
				title="Reset Tags"
				class="mixin-secondary"
				onclick={() => {
					activeTags.reset();
					activeSupertags.reset();
				}}
			>
				Reset Tags
			</TextButton>
		</FlexRow>
	</Preference>

	<Preference
		title="Blocked Content"
		display={checkDisplay('Blocked Content')}
		description="Completely prevent certain types of posts without cluttering your search."
	>
		<div>
			{#each ALL_BLOCKING_GROUPS as groupName}
				<Checkbox id={`checkbox-${groupName}`} bind:checked={blockedContent.value[groupName]}>
					{groupName}
				</Checkbox>
			{/each}
		</div>
	</Preference>

	<Preference
		title="Post Filtering"
		display={checkDisplay('Post Filtering')}
		description="Temporarily disable both Hide Seen and Hide Favourited without deleting your history or changing either individual setting."
	>
		<Checkbox id="checkbox-post-filtering" bind:checked={postFilteringEnabled.value}>
			Enable post filtering
		</Checkbox>
	</Preference>

	<Preference
		title="Hide Seen Posts"
		display={checkDisplay('Hide Seen Posts')}
		description="Hide posts you've already viewed. Your seen history is kept even when this is disabled."
	>
		<Checkbox id="checkbox-hide-seen" bind:checked={hideSeenPosts.value}>
			Hide seen posts
		</Checkbox>
	</Preference>

	<Preference
		title="Hide Favourited Posts"
		display={checkDisplay('Hide Favourited Posts')}
		description="Hide posts you've added to your favourites. Your favourites are not deleted."
	>
		<Checkbox id="checkbox-hide-favourited" bind:checked={hideFavouritedPosts.value}>
			Hide favourited posts
		</Checkbox>
	</Preference>

	<Preference
		title="Seen Tracking"
		display={checkDisplay('Seen Tracking')}
		description="Record posts as seen when you view them. Turning this off keeps your existing seen history but stops recording new posts."
	>
		<Checkbox id="checkbox-seen-tracking" bind:checked={seenTrackingEnabled.value}>
			Track seen posts
		</Checkbox>
	</Preference>

	<Preference
		title="Seen Posts Backup"
		display={checkDisplay('Seen Posts Backup')}
		description="Manage the Seen Posts history stored on this device and its separate GitHub backup."
	>
		<FlexRow>
			<TextButton
				title="Upload Seen Posts to GitHub"
				class="mixin-accent"
				onclick={handleSeenUpload}
			>
				Upload
			</TextButton>
			<TextButton
				title="Refresh Seen Posts from GitHub"
				class="mixin-secondary"
				onclick={handleSeenRefresh}
			>
				Refresh
			</TextButton>
			<TextButton
				title="Clear Seen Posts"
				class="mixin-secondary"
				onclick={() => (showClearSeenDialog = true)}
			>
				Clear
			</TextButton>
		</FlexRow>
		{#if seenBackupMessage}
			<p>{seenBackupMessage}</p>
		{/if}
	</Preference>

	<Preference
		title="Favourited Posts Backup"
		display={checkDisplay('Favourited Posts Backup')}
		description="Manage your personal favourites stored on this device and their separate GitHub backup. This does not delete the Discord delivery queue."
	>
		<FlexRow>
			<TextButton
				title="Upload Favourited Posts to GitHub"
				class="mixin-accent"
				onclick={handleFavouritesUpload}
			>
				Upload
			</TextButton>
			<TextButton
				title="Refresh Favourited Posts from GitHub"
				class="mixin-secondary"
				onclick={handleFavouritesRefresh}
			>
				Refresh
			</TextButton>
			<TextButton
				title="Clear Favourited Posts"
				class="mixin-secondary"
				onclick={() => (showClearFavouritesDialog = true)}
			>
				Clear
			</TextButton>
		</FlexRow>
		{#if favouritesBackupMessage}
			<p>{favouritesBackupMessage}</p>
		{/if}
	</Preference>

	<Preference
		title="Loop Videos"
		display={checkDisplay('Loop Videos')}
		description="By default only videos with the 'loop' tag are looped. When this setting is enabled, all videos are looped."
	>
		<Checkbox id="checkbox-always-loop" bind:checked={alwaysLoop.value}>Always Loop</Checkbox>
	</Preference>

	<Preference
		title="Autoscroll in Fullscreen"
		display={checkDisplay('Autoscroll in Fullscreen')}
		description="When enabled, fullscreen view will scroll automatically."
	>
		<FlexRow>
			<Checkbox id="checkbox-fullscreen-autplay" bind:checked={autoplayFullscreenEnabled.value}>
				Scroll automatically
			</Checkbox>
			<NumberInput bind:value={autoplayFullscreenDelay.value} min={1} max={60} step={1} />
			<span> After {autoplayFullscreenDelay.value} seconds</span>
		</FlexRow>
	</Preference>

	<Preference
		title="Result layout"
		display={checkDisplay('Result layout')}
		description="Choose how results are arranged."
	>
		<FlexRow>
			<NumberInput min={1} max={10} step={1} bind:value={resultColumns.value} />
			<Checkbox id="checkbox-wide-layout" bind:checked={wideLayoutEnabled.value}>
				Extend horizontally
			</Checkbox>
		</FlexRow>
	</Preference>

	<Preference
		title="Page Navigation"
		display={checkDisplay('Page Navigation')}
		description="Navigate using pages instead of infinite scrolling."
	>
		<Checkbox id="checkbox-page-navigation" bind:checked={pageNavigationEnabled.value}>
			Use page navigation
		</Checkbox>
	</Preference>

	<Preference
		title="Higher Resolution"
		display={checkDisplay('Higher Resolution')}
		description="When enabled, the app will always load the highest resolution available. This causes increased network consumption and can impact performance."
	>
		<Checkbox id="checkbox-high-resolution-enabled" bind:checked={highResolutionEnabled.value}>
			Enable high resolution
		</Checkbox>
	</Preference>

	<Preference
		title="Data Saver"
		display={checkDisplay('Data Saver')}
		description="When enabled, the app will only load comics on demand."
	>
		<Checkbox id="checkbox-high-resolution-enabled" bind:checked={dataSaver.value}>
			Enable data saver
		</Checkbox>
	</Preference>

	<Preference
		title="Gif Preload"
		display={checkDisplay('Gif Preload')}
		description="When enabled, GIFs will load faster if you have a powerful internet connection but consume more bandwidth. Do not enable with limited bandwidth."
	>
		<Checkbox id="checkbox-gif-preload-enabled" bind:checked={gifPreloadEnabled.value}>
			Preload GIFs
		</Checkbox>
	</Preference>

	<Preference
		title="[LEGACY] Open tags on click"
		display={checkDisplay('[LEGACY] Open tags on click')}
		description="When enabled, clicking a post will immediately display the tags. This confilicts with other features. Use at your own risk."
	>
		<Checkbox id="checkbox-tags-shortcut" bind:checked={tagsShortcut.value}>
			Open tags on click
		</Checkbox>
	</Preference>

	<Preference
		title="Reset preferences"
		display={checkDisplay('Reset preferences')}
		description="Undo all customizations and return to default values."
	>
		<TextButton
			title="Reset preferences"
			class="mixin-accent"
			onclick={() => {
				showResetDialog = true;
			}}
		>
			Reset
		</TextButton>
	</Preference>
</PageGeneric>

<ConfirmDialog
	bind:open={showResetDialog}
	title="Reset Preferences"
	warning="This will reset all your settings to default values. Are you sure you want to do that?"
	labelConfirm="Yes, reset"
	labelCancel="Cancel"
	onconfirm={reset}
/>

<ConfirmDialog
	bind:open={showClearSeenDialog}
	title="Clear Seen History"
	warning="This will permanently clear your saved seen-post history on this device and request that its GitHub backup be cleared. Are you sure?"
	labelConfirm="Yes, clear history"
	labelCancel="Cancel"
	onconfirm={handleSeenClear}
/>

<ConfirmDialog
	bind:open={showClearFavouritesDialog}
	title="Clear Favourited Posts"
	warning="This will clear your personal favourites from this device and request that the GitHub backup be cleared. It will NOT delete your Discord delivery queue. Are you sure?"
	labelConfirm="Yes, clear favourites"
	labelCancel="Cancel"
	onconfirm={handleFavouritesClear}
/>
