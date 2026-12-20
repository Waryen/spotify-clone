import type { RouterHistory } from "@tanstack/react-router";
import { all } from "redux-saga/effects";

import { authSaga } from "@/containers/auth";

export default function* rootSaga(history: RouterHistory) {
  yield all([authSaga(history)]);
}
