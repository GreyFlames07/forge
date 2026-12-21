import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { rememberModel } from "./model-cache";
import { cleanup } from "@testing-library/react";
afterEach(() => { cleanup(); rememberModel(null); window.history.replaceState({}, "", "/"); });
window.scrollTo = vi.fn();
window.HTMLElement.prototype.scrollTo = vi.fn();
window.HTMLElement.prototype.scrollIntoView = vi.fn();
window.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});
window.HTMLElement.prototype.hasPointerCapture = () => false;
window.HTMLElement.prototype.setPointerCapture = () => {};
window.HTMLElement.prototype.releasePointerCapture = () => {};
// @forge:code
// id: dashboard_test_environment
// name: Dashboard Test Environment
// description: Reset model cache, URL and React mounts between tests; substitute browser media,
//   scrolling and resize APIs.
// component: component:dashboard_workbench
// verification:
//   required: []
//   exceptions:
//   - type: unit.negative
//     reason: This is test-only fixture setup, not a production input/rejection boundary. The suite
//       asserts its configured DOM/media defaults and cleanup.
//     owner: Forge maintainers
//     review_condition: The setup gains a parser, validation rule or failure-recovery path.
// @forge:end
