import { useEffect } from "react";

import { useAppDispatch, useAppSelector } from "@/store/toolkit";

import { startSession } from "./slice";

/** Logs the user in. The status is a success once the session has started. */
export const useSession = () => {
  const dispatch = useAppDispatch();
  useEffect(() => void dispatch(startSession()), [dispatch]);

  const status = useAppSelector((state) => state.authentication.status);
  const error = useAppSelector((state) => state.authentication.error);
  return { status, error };
};

/** The logged-in user, once the session has started. */
export const useUser = () => useAppSelector((state) => state.authentication.user);
