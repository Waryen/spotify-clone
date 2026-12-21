import { useAppSelector } from "@/store/toolkit";

import { selectUser } from "./selectors";

/** The logged-in user, once the session has started. */
export const useUser = () => useAppSelector(selectUser);
