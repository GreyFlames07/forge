import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FlowStepHighlights } from "./flow-step-highlights";

describe("moving step highlights", () => {
  it("scrolls the inspector enough to reveal the destination as well as the source", () => {
    const measure = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const index = Number(this.dataset.step ?? 0);
      return { x: 0, y: index * 150, left: 0, top: index * 150, width: 280, height: 80, bottom: index * 150 + 80, right: 280, toJSON() {} };
    });
    const height = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(500);
    const scroll = vi.spyOn(HTMLElement.prototype, "scrollTo");
    render(<aside><FlowStepHighlights source={2} destination={3}>
      <ol>{[1, 2, 3].map((n) => <li key={n} data-step={n}>Step {n}</li>)}</ol>
    </FlowStepHighlights></aside>);
    expect(scroll).toHaveBeenCalledWith({ top: 46, behavior: "smooth" });
    measure.mockRestore();
    height.mockRestore();
    scroll.mockRestore();
  });

  it("moves the same boxes between measured steps and fades unused destinations", () => {
    const measure = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const index = Number((this as HTMLElement).dataset.step ?? 0);
      return { x: 0, y: index * 100, left: 0, top: index * 100, width: 280, height: index ? 80 : 400, bottom: 0, right: 280, toJSON() {} };
    });
    const content = <ol>{[1, 2, 3].map((number) => <li key={number} data-step={number}>Step {number}</li>)}</ol>;
    const { container, rerender } = render(<FlowStepHighlights source={1} destination={2}>{content}</FlowStepHighlights>);
    const boxes = container.querySelectorAll(".flow-step-outline");
    expect(boxes[0]).toHaveStyle({ transform: "translate(0px, 100px)", height: "80px" });
    rerender(<FlowStepHighlights source={2} destination={3}>{content}</FlowStepHighlights>);
    expect(container.querySelectorAll(".flow-step-outline")[0]).toBe(boxes[0]);
    expect(boxes[0]).toHaveStyle({ transform: "translate(0px, 200px)" });
    expect(boxes[1]).toHaveStyle({ transform: "translate(0px, 300px)" });
    rerender(<FlowStepHighlights source={3}>{content}</FlowStepHighlights>);
    expect(boxes[1]).toHaveStyle({ opacity: "0" });
    measure.mockRestore();
  });
});
// @forge:test_case
// component: component:dashboard_workbench
// description: 'Use Vitest with synthetic snapshots and browser geometry/network substitutes to
//   assert projections or rendered interactions. Authored cases: scrolls the inspector enough to
//   reveal the destination as well as the source; moves the same boxes between measured steps and
//   fades unused destinations.'
// id: suite_apps_dashboard_src_flow_step_highlights_test_tsx
// name: flow-step-highlights.test verification
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:highlight_flow_handoff
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
