import { call } from "redux-saga/effects";
import { toast } from "sonner";

export const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** Effects that show a toast: `yield notifySuccess("Playlist created")`. */
export const notifySuccess = (message: string) => call(() => toast.success(message));

export const notifyError = (message: string, error: unknown) =>
  call(() => toast.error(message, { description: getErrorMessage(error) }));
