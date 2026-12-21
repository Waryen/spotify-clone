import { createSlice, PayloadAction } from "@reduxjs/toolkit";

import {
  idleRequest,
  RequestState,
  setRequestError,
  setRequestPending,
  setRequestSuccess
} from "@/store/toolkit";
import type { User } from "@/types/models";
import { RequestStatus } from "@/types/requests";

export interface AuthState extends RequestState {
  accessToken?: string;
  user?: User;
}

const initialState: AuthState = { ...idleRequest };

const authSlice = createSlice({
  name: "authentication",
  initialState,
  reducers: {
    /**
     * Logs the user in, from a saved token if there is one. Only once: React's strict mode starts
     * it twice, and a refused login fails before the second time.
     */
    startSession: (state) => {
      if (state.status === RequestStatus.IDLE) setRequestPending(state);
    },
    sessionStarted: (state, action: PayloadAction<User>) => {
      setRequestSuccess(state);
      state.user = action.payload;
    },
    sessionFailed: (state, action: PayloadAction<string>) => {
      setRequestError(state, action.payload);
    },
    accessTokenChanged: (state, action: PayloadAction<string>) => {
      state.accessToken = action.payload;
    },
    /** Forgets the session and sends the user to the Spotify login. */
    login: (state) => {
      setRequestPending(state);
      delete state.accessToken;
      delete state.user;
    }
  }
});

export const { startSession, sessionStarted, sessionFailed, accessTokenChanged, login } =
  authSlice.actions;

export default authSlice.reducer;
