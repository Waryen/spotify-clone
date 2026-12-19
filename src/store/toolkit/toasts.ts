import { call } from "redux-saga/effects";
import { toast } from "sonner";

/** Effects that show a toast: `yield notifySuccess("Playlist created")`. */
export const notifySuccess = (message: string) => call(() => toast.success(message));

export const notifyError = (message: string, description?: string) =>
  call(() => toast.error(message, { description }));
