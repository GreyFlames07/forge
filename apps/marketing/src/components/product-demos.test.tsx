import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import { CliDemo, SkillsDemo, DashboardDemo } from "./product-demos";

// jsdom has no layout; render the graph's custom records while testing selection.
vi.mock("@xyflow/react", async (original) => {
  const actual = await original<typeof import("@xyflow/react")>();
  return {
    ...actual,
    Handle: () => null,
    ReactFlow: ({ nodes, nodeTypes, ...props }: any) => (
      <div
        data-testid="fixed-graph"
        data-draggable={String(props.nodesDraggable)}
        data-pan={String(props.panOnDrag)}
      >
        {nodes.map((node: any) => {
          const Record = nodeTypes[node.type];
          return Record ? <Record key={node.id} data={node.data} /> : null;
        })}
      </div>
    ),
  };
});

describe("product demonstrations", () => {
  it("returns both demos to the start and keeps playing", () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(
          private callback: (entries: { isIntersecting: boolean }[]) => void,
        ) {}
        observe() {
          this.callback([{ isIntersecting: true }]);
        }
        disconnect() {}
      },
    );
    try {
      render(
        <>
          <CliDemo />
          <SkillsDemo />
        </>,
      );
      fireEvent.click(
        screen.getByRole("button", { name: "Open the dashboard" }),
      );
      fireEvent.click(screen.getByRole("button", { name: /forge-review/ }));
      // Keyboard focus and pointer inspection must hold the selected item.
      const skill = screen.getByRole("button", { name: /forge-review/ });
      fireEvent.focus(skill);
      act(() => {
        vi.advanceTimersByTime(20000);
      });
      expect(skill).toHaveAttribute("aria-pressed", "true");
      fireEvent.blur(skill, { relatedTarget: document.body });
      const command = screen.getByRole("button", {
        name: "Open the dashboard",
      });
      fireEvent.click(command);
      const demo = command.closest(".product-demo")!;
      fireEvent.mouseEnter(demo);
      act(() => {
        vi.advanceTimersByTime(20000);
      });
      expect(command).toHaveAttribute("aria-pressed", "true");
      fireEvent.mouseLeave(demo);
      // Reset the skill timing after the pointer-only check above.
      fireEvent.click(skill);
      act(() => {
        vi.advanceTimersByTime(4000);
      });
      expect(
        screen.getByRole("button", { name: "Set up a project" }),
      ).toHaveAttribute("aria-pressed", "true");
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(
        screen.getByRole("button", { name: /forge-business/ }),
      ).toHaveAttribute("aria-pressed", "true");
      act(() => {
        vi.advanceTimersByTime(6500);
      });
      expect(
        screen.getByRole("button", { name: /forge-hydrate/ }),
      ).toHaveAttribute("aria-pressed", "true");
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
  it("lets readers choose a command without playback controls", async () => {
    const user = userEvent.setup();
    render(<CliDemo />);
    await user.click(
      screen.getByRole("button", { name: "Open the dashboard" }),
    );
    expect(
      screen.getByText("forge launch --local", { exact: false }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /^(Play|Pause)$/ }),
    ).not.toBeInTheDocument();
  });
  it("keeps the selected skill and its explanation together", async () => {
    const user = userEvent.setup();
    render(<SkillsDemo />);
    await user.click(screen.getByRole("button", { name: /forge-security/ }));
    expect(
      screen.getByText(/Have your agent check who can access each operation/),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /forge-security/ }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.queryByRole("button", { name: /^(Play|Pause)$/ }),
    ).not.toBeInTheDocument();
  });
  it("updates dashboard source details when a component is selected", async () => {
    const user = userEvent.setup();
    render(<DashboardDemo />);
    expect(screen.getByTestId("fixed-graph")).toHaveAttribute(
      "data-draggable",
      "false",
    );
    expect(screen.getByTestId("fixed-graph")).toHaveAttribute(
      "data-pan",
      "false",
    );
    await user.click(screen.getByRole("button", { name: "Components" }));
    await user.click(screen.getByRole("button", { name: "Access check" }));
    expect(screen.getByText("src/api/access.py")).toBeVisible();
    expect(
      screen.queryByText("src/storage/note_repository.py"),
    ).not.toBeInTheDocument();
  });
  it("only drills into the application node in the system preview", () => {
    render(<DashboardDemo />);
    expect(
      screen.queryByRole("button", { name: "Member" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Identity provider" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Identity provider"));
    expect(
      screen.getByRole("button", { name: "Notes app" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Notes app" }));
    expect(
      screen.getByRole("button", { name: "Access check" }),
    ).toBeInTheDocument();
  });
  it("shows a complete command without typing for reduced motion", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    try {
      render(<CliDemo />);
      expect(screen.getByText(/forge init --local-only/)).toBeVisible();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

// @forge:test_case
// id: product_demos_test_tsx
// name: product demos test tsx
// description: Verify product demos.test behavior.
// verifies: []
// @forge:end
