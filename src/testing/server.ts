import { setupServer } from "msw/node";

import { handlers } from "./handlers";

/** Answers the requests of the unit tests. `setupTests.ts` starts and resets it. */
export const server = setupServer(...handlers);
