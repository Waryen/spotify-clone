import { combineReducers } from "@reduxjs/toolkit";

import { authReducer } from "@/containers/auth";

const rootReducer = combineReducers({
  authentication: authReducer
});

export default rootReducer;
