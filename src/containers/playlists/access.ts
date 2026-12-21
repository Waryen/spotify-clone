import type { Playlist } from "@/types/models";

/** What the user may do with the tracks of a playlist. */
export enum PlaylistAccess {
  /** No playlist is selected. */
  NONE = "none",
  /** Only its owner can change it, as it is not collaborative. */
  READ_ONLY = "read-only",
  EDITABLE = "editable"
}

export const accessTo = (playlist: Playlist | undefined, userId: string | undefined) => {
  if (!playlist) return PlaylistAccess.NONE;
  const isEditable = playlist.isCollaborative || playlist.ownerId === userId;
  return isEditable ? PlaylistAccess.EDITABLE : PlaylistAccess.READ_ONLY;
};
