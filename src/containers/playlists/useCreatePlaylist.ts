import { useCallback } from "react";

import type { NewPlaylist } from "@/services/spotify";
import { useAppDispatch } from "@/store/toolkit";

import { createPlaylist } from "./slice";

/** Creates a playlist: it is in the library at once, and opens when Spotify confirms it. */
export const useCreatePlaylist = () => {
  const dispatch = useAppDispatch();
  return useCallback(
    (playlist: NewPlaylist) => void dispatch(createPlaylist(playlist)),
    [dispatch]
  );
};
