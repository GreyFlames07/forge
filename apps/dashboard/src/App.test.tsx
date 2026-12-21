import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect } from "vitest";
import App from "./App";
import {
  pages,
  modelPages,
  sidebarPages,
  flattenPages,
} from "./pages";

describe("minimal dashboard outline", () => {
  it("opens Architecture with a single page title", async () => {
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: "Architecture" })).toBeVisible();
    expect(await screen.findByRole("region", { name: "System context" })).toBeVisible();
    expect(screen.queryByRole("navigation", { name: "breadcrumb" })).not.toBeInTheDocument();
  });
  it("starts with Architecture open and lets sections expand independently", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByRole("button", { name: "Containers" })).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "Toggle Architecture subpages" }),
    );
    expect(
      screen.queryByRole("button", { name: "Containers" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Entities" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Toggle Decisions subpages" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Toggle Data subpages" })).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Toggle Architecture subpages" }),
    );
    await user.click(screen.getByRole("button", { name: "Containers" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Containers" })).toHaveAttribute(
      "aria-current",
      "page",
    ));
  });
  it("preserves glossary views alongside the architecture model", () => {
    expect(modelPages.map((page) => page.name)).toEqual([
      "Architecture",
      "Data",
      "Decisions",
      "Supporting documents",
    ]);
    expect(
      pages
        .find((page) => page.name === "Data")
        ?.children.map((page) => page.name),
    ).toEqual([]);
    expect(
      flattenPages(modelPages[0].children).map((page) => page.name),
    ).toEqual(["Containers", "Components"]);
    expect(
      pages
        .find((page) => page.name === "Architecture")
        ?.children.map((page) => page.name),
    ).toEqual(["Containers", "Components"]);
  });
  it("keeps architecture navigation focused and removes redundant architecture pages", () => {
    render(<App />);
    expect(
      screen.queryByRole("button", { name: "Toggle Overview subpages" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Project context" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Flows" }),
    ).not.toBeInTheDocument();
    const architecture = screen
      .getByRole("button", { name: "Architecture" })
      .closest("li")!;
    expect(
      within(architecture).getByRole("button", { name: "Containers" }),
    ).toBeInTheDocument();
    expect(
      within(architecture).getByRole("button", { name: "Components" }),
    ).toBeInTheDocument();
  });
  it("shows only the agreed MVP pages without factory or results pages", () => {
    expect(sidebarPages.map((page) => page.name)).toEqual([
      "Architecture", "Data", "Decisions", "Supporting documents", "Requirements", "Testing",
    ]);
    expect(sidebarPages.find(page => page.name === "Requirements")?.children).toEqual([]);
    expect(sidebarPages.filter(page => !["Architecture", "Testing & validation", "Deployments"].includes(page.name)).every(page => page.children.length === 0)).toBe(true);
  });
  it("opens consolidated specifications from existing links", () => {
    window.history.replaceState({}, "", "/?page=Requirements");
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: "Requirements" })).toBeVisible();
  });
  it("lists each section's subpages vertically at one level", async () => {
    const user = userEvent.setup();
    render(<App />);
    for (const section of sidebarPages) {
      if (section.children.length && !["Architecture", "Testing & validation"].includes(section.name))
        await user.click(
          screen.getByRole("button", {
            name: `Toggle ${section.name} subpages`,
          }),
        );
      const entries = section.children.map((page) =>
        screen.getByRole("button", { name: page.name }).closest("li")!,
      );
      for (const entry of entries) {
        expect(entry.parentElement).toBe(entries[0].parentElement);
        expect(within(entry).queryByRole("list")).not.toBeInTheDocument();
      }
    }
  });
  it("shows only appearance controls in the local footer", () => {
    render(<App />);
    expect(screen.queryByRole("button", { name: "Access controls" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Profile" })).not.toBeInTheDocument();
    expect(screen.queryByText("Sign out")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^(Dark|Light) mode$/ })).toBeVisible();
  });
  it.each(["Access controls", "Sign in", "Sign out"])("does not expose %s through local deep links", (page) => {
    window.history.replaceState({}, "", `/?page=${encodeURIComponent(page)}`);
    render(<App />);
    expect(screen.getByRole("heading", { name: "Architecture", level: 1 })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Continue locally" })).not.toBeInTheDocument();
  });
  it("switches and persists appearance from the sidebar", async () => {
    localStorage.clear();
    const user = userEvent.setup();
    const view = render(<App />);
    for (let i = 0; i < 3; i++) {
      await user.click(screen.getByRole("button", { name: "Dark mode" }));
      expect(document.documentElement).toHaveClass("dark");
      await user.click(screen.getByRole("button", { name: "Light mode" }));
      expect(document.documentElement).not.toHaveClass("dark");
    }
    await user.click(screen.getByRole("button", { name: "Dark mode" }));
    view.unmount();
    render(<App />);
    expect(document.documentElement).toHaveClass("dark");
    await user.click(screen.getByRole("button", { name: "Light mode" }));
    localStorage.clear();
  });
});
// @forge:test_case
// component: component:dashboard_workbench
// description: 'Use Vitest with synthetic snapshots and browser geometry/network substitutes to
//   assert projections or rendered interactions. Authored cases: shows only a bullet list for each
//   page with a single header title; starts with Architecture open and lets sections expand independently;
//   preserves glossary views alongside the architecture model; keeps architecture navigation focused
//   and removes redundant architecture pages; shows only the agreed MVP pages without factory or
//   results pages; opens consolidated specifications from existing links; lists each section; shows
//   only appearance controls in the local footer; switches and persists appearance from the sidebar.'
// id: suite_apps_dashboard_src_app_test_tsx
// name: App.test verification
// verifies:
// - criterion: criterion:architecture_model_navigation
//   description: Navigation retains model sections and removed routes cannot revive factory controls.
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:render_workbench
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:requirements_navigation
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: criterion:architecture_model_navigation
//   types:
//   - unit.happy
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end

it.each(["Work", "Deployments", "Test results", "Maintenance"])("does not revive retired %s views", async (name) => {
  window.history.replaceState({}, "", `/?page=${encodeURIComponent(name)}`);
  render(<App />);
  expect(await screen.findByRole("heading", {level: 1, name: "Architecture"})).toBeVisible();
  expect(screen.queryByRole("button", {name: "Run tests"})).not.toBeInTheDocument();
  expect(screen.queryByRole("button", {name: "Deployments"})).not.toBeInTheDocument();
});
