import { MemoryRouter } from "react-router-dom";
import { createModelGraph } from "./model-diagram";
import { within, act, fireEvent, render, screen } from "@testing-library/react";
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
        screen.getByRole("button", { name: "Open the Dashboard" }),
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
        name: "Open the Dashboard",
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
        screen.getByRole("button", { name: "Set Up a Project" }),
      ).toHaveAttribute("aria-pressed", "true");
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(screen.getByRole("button", { name: /^forge$/ })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      act(() => {
        vi.advanceTimersByTime(6500);
      });
      expect(
        screen.getByRole("button", { name: /forge-setup/ }),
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
      screen.getByRole("button", { name: "Open the Dashboard" }),
    );
    expect(
      within(screen.getByLabelText("CLI command preview")).getByText(
        "forge launch",
        { exact: false },
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /^(Play|Pause)$/ }),
    ).not.toBeInTheDocument();
  });
  it("keeps the selected skill and its explanation together", async () => {
    const user = userEvent.setup();
    render(<SkillsDemo />);
    await user.click(screen.getByRole("button", { name: /forge-architect/ }));
    expect(
      screen.getByText(/Clarify who has the problem and what needs to improve/),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /forge-architect/ }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.queryByRole("button", { name: /^(Play|Pause)$/ }),
    ).not.toBeInTheDocument();
  });
  it("updates dashboard source details when a component is selected", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <DashboardDemo />
      </MemoryRouter>,
    );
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
    expect(screen.getByText("authorize_read")).toBeVisible();
    expect(screen.queryByText("read_document")).not.toBeInTheDocument();
  });
  it("uses the model page example and drills from containers to its components", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <DashboardDemo />
      </MemoryRouter>,
    );
    for (const node of createModelGraph("flows", true).nodes) {
      expect(
        within(screen.getByTestId("fixed-graph")).getByText(node.data.label),
      ).toBeVisible();
    }
    expect(screen.queryByText("Forge Workbench")).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Forge workspace helpers" }),
    );
    for (const node of createModelGraph("architecture", true).nodes.filter(
      (node) => node.data.kind === "Component",
    )) {
      expect(
        screen.getByRole("button", { name: node.data.label }),
      ).toBeVisible();
    }
    await user.click(
      screen.getByRole("button", { name: "Knowledge repository" }),
    );
    expect(
      screen.getByText("examples/forge_workspace/src/knowledge.py"),
    ).toBeVisible();
    expect(screen.getByText("read_document")).toBeVisible();
    expect(screen.getByText(/access-check design needs review/)).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Explore This Model" }),
    ).toHaveAttribute("href", "/model?view=example#architecture");
    await user.click(screen.getByRole("button", { name: "Containers" }));
    expect(
      screen.getByRole("button", { name: "Forge workspace helpers" }),
    ).toBeVisible();
  });
  it("lets readers browse every command and skill in either direction", async () => {
    const user = userEvent.setup();
    render(
      <>
        <CliDemo />
        <SkillsDemo />
      </>,
    );
    await user.click(screen.getByRole("button", { name: "Previous Command" }));
    expect(
      screen.getByRole("button", { name: "Open the Dashboard" }),
    ).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Next Command" }));
    expect(
      screen.getByRole("button", { name: "Set Up a Project" }),
    ).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Previous Skill" }));
    expect(
      screen.getByRole("button", { name: /forge-review/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Next Skill" }));
    expect(screen.getByRole("button", { name: /^forge$/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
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
      expect(
        screen.getByText("forge init", { selector: "code" }),
      ).toBeVisible();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
// @forge:test_case
// description: Verify product demos.test behavior.
// id: product_demos_test_tsx
// name: product demos test tsx
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: marketing_unit
// covers:
// - subject: code:render_product_demos
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
