import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import type { User } from "@/types/models";
import type { RequestStatus } from "@/types/requests";

interface AuthState {
  status: RequestStatus;
  error?: string;
  accessToken?: string;
  user?: User;
}

const authSlice = createSlice({
  name: "authentication",
  initialState: { status: "idle" } as AuthState,
  reducers: {
    /**
     * Logs the user in, from a saved token if there is one. Only once: React's strict mode starts
     * it twice, and a refused login fails before the second time.
     */
    startSession: (state) => {
      if (state.status === "idle") state.status = "pending";
    },
    sessionStarted: (state, { payload: user }: PayloadAction<User>) => {
      state.status = "success";
      state.user = user;
    },
    sessionFailed: (state, { payload: error }: PayloadAction<string>) => {
      state.status = "error";
      state.error = error;
    },
    accessTokenChanged: (state, { payload: accessToken }: PayloadAction<string>) => {
      state.accessToken = accessToken;
    },
    /** Forgets the session and sends the user to the Spotify login. */
    login: (): AuthState => ({ status: "pending" })
  }
});

export const { startSession, sessionStarted, sessionFailed, accessTokenChanged, login } =
  authSlice.actions;

export default authSlice.reducer;
