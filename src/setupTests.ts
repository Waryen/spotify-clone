// jest-dom adds custom DOM matchers, such as toHaveTextContent, to Vitest's expect.
// learn more: https://github.com/testing-library/jest-dom
import "@testing-library/jest-dom/vitest";

import axios from "axios";

import { FakeIntersectionObserver } from "./testing/intersectionObserver";
import { server } from "./testing/server";

// With XMLHttpRequest, jsdom sends CORS preflight requests, which the mocks would have to answer.
axios.defaults.adapter = "fetch";

// jsdom cannot scroll, which the router does on each new page.
window.scrollTo = () => {};

// Nor does it know what is in view.
window.IntersectionObserver = FakeIntersectionObserver;

// No unit test reaches the network.
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
