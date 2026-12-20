import { act } from "@testing-library/react";

const observers = new Set<FakeIntersectionObserver>();

/** jsdom has no layout, so nothing is ever in view until a test calls `scrollToEnd`. */
export class FakeIntersectionObserver implements IntersectionObserver {
  readonly root = null;
  readonly rootMargin = "";
  readonly scrollMargin = "";
  readonly thresholds = [];
  readonly targets = new Set<Element>();

  constructor(private readonly callback: IntersectionObserverCallback) {
    observers.add(this);
  }

  observe(target: Element) {
    this.targets.add(target);
  }

  unobserve(target: Element) {
    this.targets.delete(target);
  }

  disconnect() {
    observers.delete(this);
  }

  takeRecords() {
    return [];
  }

  enter(target: Element) {
    this.callback([{ target, isIntersecting: true } as IntersectionObserverEntry], this);
  }
}

/** Brings what is observed inside `container` into view, as scrolling to its end would. */
export const scrollToEnd = (container: Element) =>
  act(() => {
    for (const observer of [...observers]) {
      for (const target of observer.targets) {
        if (container.contains(target)) observer.enter(target);
      }
    }
  });
