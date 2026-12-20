import type { RootState } from "@/store/store";

export const selectPlaylists = (state: RootState) => state.playlists.items;
export const selectPlaylistsStatus = (state: RootState) => state.playlists.status;
