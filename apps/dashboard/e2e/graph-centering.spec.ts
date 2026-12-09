import { expect, test } from "@playwright/test";

// @forge:test_case
// id: architecture_graph_centering
// name: Architecture graph centering
// description: Render the real local Forge model across Architecture, Containers and Components,
//   resize the viewport and toggle the sidebar, and verify the diagram remains centered in its canvas.
// verifies:
// - criterion: criterion:flow_inspect_system_context_03_behavior
//   description: All three architecture levels center their rendered bounds after navigation and resize.
// symbol: architecture diagrams center after navigation and resize
// @forge:end
test("architecture diagrams center after navigation and resize", async ({ page }) => {
  for (const view of ["Architecture", "Containers", "Components"]) {
    await Promise.all([
      page.waitForResponse(response => response.url().endsWith("/forge-model.json") && response.ok()),
      page.goto(`/?page=${view}`),
    ]);
    const canvas = page.locator(".c1-canvas");
    await expect(canvas.locator(".react-flow__node").first()).toBeVisible();
    const centered = async () => canvas.evaluate(element => {
      const frame = element.getBoundingClientRect();
      const nodes = [...element.querySelectorAll(".react-flow__node")].map(node => node.getBoundingClientRect());
      const x = (Math.min(...nodes.map(node => node.left)) + Math.max(...nodes.map(node => node.right))) / 2;
      const y = (Math.min(...nodes.map(node => node.top)) + Math.max(...nodes.map(node => node.bottom))) / 2;
      return Math.max(Math.abs(x - frame.left - frame.width / 2), Math.abs(y - frame.top - frame.height / 2),
        ...nodes.flatMap(node => [frame.left - node.left, node.right - frame.right, frame.top - node.top, node.bottom - frame.bottom]));
    });
    await expect.poll(centered).toBeLessThan(2);
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: size.width - 120, height: size.height - 80 });
    await expect.poll(centered).toBeLessThan(2);
    await page.locator("header").getByRole("button", { name: "Toggle Sidebar" }).click();
    await expect.poll(centered).toBeLessThan(2);
    await page.setViewportSize(size);
  }
});
