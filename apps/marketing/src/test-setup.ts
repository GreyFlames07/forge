import "@testing-library/jest-dom/vitest";
if (typeof window !== "undefined")
  window.IntersectionObserver = class {
    readonly root = null;
    readonly rootMargin = "0px";
    readonly thresholds = [0];
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  };
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";
// Local credentials must never turn UI tests into live authentication requests.
vi.stubEnv("VITE_SUPABASE_URL", "");
vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "");
afterEach(cleanup);
if (typeof window !== "undefined") {
  window.scrollTo = vi.fn();
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  window.HTMLElement.prototype.scrollTo = vi.fn();
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
// jsdom does not implement pointer capture used by Radix Select.
if (typeof window !== "undefined") {
  window.HTMLElement.prototype.hasPointerCapture = () => false;
  window.HTMLElement.prototype.setPointerCapture = () => {};
  window.HTMLElement.prototype.releasePointerCapture = () => {};
}
// @forge:code
// id: commercial_test_environment
// name: Commercial Test Environment
// description: Install shared DOM assertion helpers and browser substitutes for isolated component
//   tests.
// component: component:commercial_site
// verification:
//   required: []
//   exceptions:
//   - type: unit.negative
//     reason: This is test-only fixture setup, not a production input/rejection boundary. The suite
//       asserts its configured DOM/media defaults and cleanup.
//     owner: Forge maintainers
//     review_condition: The setup gains a parser, validation rule or failure-recovery path.
// @forge:end
