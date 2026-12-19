import { FC, ReactNode, useEffect } from "react";

import { useAppDispatch, useAppSelector } from "@/store/toolkit";
import { RequestStatus } from "@/types/requests";

import { selectAuthError, selectAuthStatus } from "./selectors";
import { startSession } from "./slice";

type AuthProviderProps = {
  children: ReactNode;
};

const AuthProvider: FC<AuthProviderProps> = ({ children }: AuthProviderProps) => {
  const dispatch = useAppDispatch();
  const status = useAppSelector(selectAuthStatus);
  const error = useAppSelector(selectAuthError);

  useEffect(() => {
    dispatch(startSession());
  }, [dispatch]);

  if (status === RequestStatus.SUCCESS) return <>{children}</>;
  if (status === RequestStatus.ERROR) return <p role="alert">Authentication failed. {error}</p>;

  return null;
};

export default AuthProvider;
