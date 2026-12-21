import { afterEach, expect, it, vi } from "vitest";
import { act, render, screen, fireEvent } from "@testing-library/react";
import { ThemeToggle } from "./theme-toggle";

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  vi.unstubAllGlobals();
});
it("persists an explicit preference and restores it on remount", () => {
  localStorage.setItem("forge-theme", "light");
  const first = render(<ThemeToggle />);
  fireEvent.click(screen.getByRole("button", { name: "Switch to Dark Mode" }));
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(localStorage.getItem("forge-theme")).toBe("dark");
  first.unmount();
  render(<ThemeToggle />);
  expect(
    screen.getByRole("button", { name: "Switch to Light Mode" }),
  ).toBeInTheDocument();
});
it("uses system theme until a preference is saved and follows cross-tab changes", () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  render(<ThemeToggle />);
  expect(document.documentElement.dataset.theme).toBe("dark");
  localStorage.setItem("forge-theme", "light");
  fireEvent(window, new Event("storage"));
  expect(document.documentElement.dataset.theme).toBe("light");
});
// @forge:test_case
// component: component:commercial_site
// description: 'Render components or call browser helpers with mocked account/provider responses
//   and assert user-visible state and request behavior. Authored cases: persists an explicit preference
//   and restores it on remount; uses system theme until a preference is saved and follows cross-tab
//   changes.'
// id: suite_apps_marketing_src_components_theme_toggle_test_tsx
// name: theme-toggle.test verification
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: marketing_unit
// covers:
// - subject: code:persist_commercial_theme
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end

it("anchors the reveal to the button centre", async () => {
  localStorage.setItem("forge-theme", "light");
  const originalStart = document.startViewTransition;
  const originalAnimate = document.documentElement.animate;
  const animate = vi.fn();
  let finish!: () => void;
  document.documentElement.animate = animate;
  document.startViewTransition = vi.fn((update: () => void) => {
    update();
    return {
      ready: Promise.resolve(),
      finished: new Promise<void>((resolve) => {
        finish = resolve;
      }),
      skipTransition: vi.fn(),
    };
  }) as unknown as typeof document.startViewTransition;
  try {
    render(<ThemeToggle />);
    const button = screen.getByRole("button", { name: "Switch to Dark Mode" });
    vi.spyOn(button, "getBoundingClientRect").mockReturnValue({
      left: 720,
      top: 24,
      width: 44,
      height: 44,
    } as DOMRect);
    await act(async () => {
      fireEvent.click(button);
    });
    expect(
      document.documentElement.style.getPropertyValue("--theme-origin-x"),
    ).toBe("742px");
    expect(
      document.documentElement.style.getPropertyValue("--theme-origin-y"),
    ).toBe("46px");
    expect(animate.mock.calls[0][0]["--theme-reveal-radius"][0]).toBe("-48px");
    await act(async () => {
      finish();
    });
    await act(async () => {
      fireEvent.click(button);
    });
    expect(animate.mock.calls[1][0]["--theme-reveal-radius"][1]).toBe("-48px");
    expect(animate.mock.calls[1][1].pseudoElement).toBe(
      "::view-transition-new(root)",
    );
    await act(async () => {
      finish();
    });
  } finally {
    document.startViewTransition = originalStart;
    document.documentElement.animate = originalAnimate;
    delete document.documentElement.dataset.themeTransition;
  }
});
