import { combineReducers } from "@reduxjs/toolkit";

import { authReducer } from "@/containers/auth";
import { playlistsReducer } from "@/containers/playlists";

const rootReducer = combineReducers({
  authentication: authReducer,
  playlists: playlistsReducer
});

export default rootReducer;
