import { expect, test, type Page } from "@playwright/test";

type TransitionWindow = Window & { routeAnimations?: Animation[] };

async function sample(page: Page, time: number) {
  return page.evaluate(async (time) => {
    const animations = (window as TransitionWindow).routeAnimations!;
    animations.forEach((animation) => {
      animation.currentTime = time;
    });
    await new Promise(requestAnimationFrame);
    const style = (pseudo: string) =>
      getComputedStyle(document.documentElement, pseudo);
    return {
      oldBodyOpacity: Number(style("::view-transition-old(root)").opacity),
      newBodyOpacity: Number(style("::view-transition-new(root)").opacity),
      position: style("::view-transition-group(page-title-first)").transform,
      oldOpacity: Number(
        style("::view-transition-old(page-title-first)").opacity,
      ),
      newOpacity: Number(
        style("::view-transition-new(page-title-first)").opacity,
      ),
    };
  }, time);
}

for (const [from, to, name] of [
  ["/", "/model", "Model"],
  ["/model", "/", "Forge Home"],
]) {
  test(`headline morph settles before incoming text appears: ${from} to ${to}`, async ({
    page,
  }, testInfo) => {
    // Freeze native snapshots so we can inspect actual intermediate animation frames.
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.addInitScript(() => {
      const start = document.startViewTransition.bind(document);
      document.startViewTransition = ((update: Parameters<typeof start>[0]) => {
        const transition = start(update);
        void transition.ready.then(() => {
          const animations = document
            .getAnimations()
            .filter((animation) =>
              Number.isFinite(animation.effect?.getComputedTiming().endTime),
            );
          animations.forEach((animation) => {
            animation.pause();
            animation.currentTime = 0;
          });
          (window as TransitionWindow).routeAnimations = animations;
        });
        return transition;
      }) as typeof document.startViewTransition;
    });
    await page.goto(from);
    const lineBounds = await page.locator(".hero-title-first").boundingBox();
    const headingBounds = await page.locator("h1").boundingBox();
    expect(lineBounds!.width).toBeLessThanOrEqual(headingBounds!.width);
    const header = page.getByRole("banner");
    const menu = header.getByRole("button", { name: "Open Menu", exact: true });
    if (name === "Model" && (await menu.isVisible())) await menu.click();
    await header.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(to);
    await page.waitForFunction(
      () => (window as TransitionWindow).routeAnimations?.length,
    );
    const start = await sample(page, 0);
    const outgoing = await sample(page, 150);
    expect(outgoing.position).not.toBe(start.position);
    expect(outgoing.oldOpacity).toBeGreaterThan(0);
    expect(outgoing.newOpacity).toBe(0);
    expect(outgoing.oldBodyOpacity).toBe(1);
    expect(outgoing.newBodyOpacity).toBe(1);
    const beforeSwap = await sample(page, 299);
    expect(beforeSwap.oldBodyOpacity).toBe(1);
    const swap = await sample(page, 300);
    expect(swap.oldBodyOpacity).toBe(0);
    expect(swap.newBodyOpacity).toBe(1);
    await sample(page, 150);
    await page.screenshot({ path: testInfo.outputPath("outgoing-morph.png") });
    const incoming = await sample(page, 420);
    expect(incoming.oldOpacity).toBe(0);
    expect(incoming.newOpacity).toBeGreaterThan(0);
    expect(incoming.oldBodyOpacity).toBe(0);
    expect(incoming.newBodyOpacity).toBe(1);
    await page.screenshot({
      path: testInfo.outputPath("incoming-at-rest.png"),
    });
    const settled = await sample(page, 600);
    expect(settled.position).toBe(incoming.position);
    expect(settled.newOpacity).toBeGreaterThan(incoming.newOpacity);
    await page.evaluate(() =>
      (window as TransitionWindow).routeAnimations!.forEach((animation) =>
        animation.finish(),
      ),
    );
  });
}

// @forge:test_case
// id: commercial_page_transition_browser
// name: Commercial Page Transition Browser
// description: Sample native Home and Model transition frames in both directions to check outgoing
//   movement, sequential opacity, opaque page-body swaps and stationary incoming headings at phone,
//   tablet and desktop sizes.
// component: component:commercial_site
// verifies: []
// @forge:end
