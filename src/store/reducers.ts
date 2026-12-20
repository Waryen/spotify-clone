import { combineReducers } from "@reduxjs/toolkit";

import { authReducer } from "@/containers/auth";
import { playlistsReducer, playlistTracksReducer } from "@/containers/playlists";
import { searchReducer } from "@/containers/search";

const rootReducer = combineReducers({
  authentication: authReducer,
  playlists: playlistsReducer,
  playlistTracks: playlistTracksReducer,
  search: searchReducer
});

export default rootReducer;
