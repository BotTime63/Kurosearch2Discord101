
import { PersistentState } from './persistent.state.svelte';
import { StorageKey } from './storage-keys';

export const hideSeenPosts = PersistentState.localBool(
	StorageKey.HideSeenPosts,
	false
);

export const hideFavouritedPosts = PersistentState.localBool(
	StorageKey.HideFavouritedPosts,
	false
);

export const seenTrackingEnabled = PersistentState.localBool(
	StorageKey.SeenTrackingEnabled,
	true
);

export const postFilteringEnabled = PersistentState.localBool(
	StorageKey.PostFilteringEnabled,
	true
);
