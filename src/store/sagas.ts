import { all } from "redux-saga/effects";

import { authSaga } from "@/containers/auth";

export default function* rootSaga() {
  yield all([authSaga()]);
}
