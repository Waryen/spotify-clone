import type { RootState } from "@/store/store";

export const selectAccessToken = (state: RootState) => state.authentication.accessToken;
export const selectUser = (state: RootState) => state.authentication.user;
export const selectAuthStatus = (state: RootState) => state.authentication.status;
export const selectAuthError = (state: RootState) => state.authentication.error;
