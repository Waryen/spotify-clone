import { combineReducers } from "@reduxjs/toolkit";

import { authReducer } from "@/containers/auth";
import { playlistsReducer, playlistTracksReducer } from "@/containers/playlists";

const rootReducer = combineReducers({
  authentication: authReducer,
  playlists: playlistsReducer,
  playlistTracks: playlistTracksReducer
});

export default rootReducer;
