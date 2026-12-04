import { loadPlans } from "./lib/accounts";
import { describe, expect, it, vi } from "vitest";
import {
  render,
  screen,
  within,
  waitFor,
  fireEvent,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  MemoryRouter,
  Routes,
  Route,
  createMemoryRouter,
  createRoutesFromElements,
  RouterProvider,
} from "react-router-dom";
import App, { pageRoutes } from "./App";
vi.mock("./lib/accounts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./lib/accounts")>()),
  loadPlans: vi.fn().mockResolvedValue([]),
}));
function setup(path = "/") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<App />}>{pageRoutes}</Route>
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}
describe("marketing journeys", () => {
  it("displays fetched AUD amounts for each billing interval", async () => {
    vi.mocked(loadPlans).mockResolvedValueOnce([
      { cycle: "monthly", amount: 500, currency: "aud" },
      { cycle: "annual", amount: 5000, currency: "aud" },
    ]);
    const user = setup("/pricing");
    expect(await screen.findByText("A$5.00")).toBeVisible();
    await user.click(screen.getByRole("tab", { name: "Annually" }));
    expect(screen.getByText("A$50.00")).toBeVisible();
    expect(screen.getByText("/ year")).toBeVisible();
  });
  it("shows an unavailable state rather than a placeholder price on failure", async () => {
    vi.mocked(loadPlans).mockRejectedValueOnce(new Error("unavailable"));
    setup("/pricing");
    expect(screen.getByText("Loading pricing…")).toBeVisible();
    expect(await screen.findByText("Pricing unavailable")).toBeVisible();
  });

  it("switches file diagrams immediately when reduced motion is requested", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true })),
    );
    try {
      const user = setup("/model");
      const diagram = within(
        screen.getByRole("group", { name: "Files diagram" }),
      );
      await user.click(screen.getByRole("tab", { name: "Example" }));
      expect(diagram.getByRole("button", { name: "knowledge/" })).toBeVisible();
      await user.click(screen.getByRole("tab", { name: "Vocabulary" }));
      expect(
        diagram.queryByRole("button", { name: "knowledge/" }),
      ).not.toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it.each([
    "architecture",
    "data",
    "flows",
    "requirements & tests",
    "decisions",
    "files",
    "review",
  ])("supports keyboard category navigation in %s details", async (topic) => {
    const user = setup("/model");
    await user.click(
      screen.getByRole("button", { name: `Details about ${topic}` }),
    );
    const popup = within(screen.getByRole("dialog"));
    const tabs = popup.getAllByRole("tab");
    await user.click(tabs[0]);
    for (let index = 1; index <= tabs.length; index++) {
      await user.keyboard("{ArrowRight}");
      expect(tabs[index % tabs.length]).toHaveFocus();
      expect(tabs[index % tabs.length]).toHaveAttribute(
        "aria-selected",
        "true",
      );
      expect(popup.getAllByRole("tabpanel")).toHaveLength(1);
    }
  });
  it.each([
    "architecture",
    "data",
    "flows",
    "requirements & tests",
    "decisions",
    "files",
    "review",
  ])("returns focus after closing %s details", async (topic) => {
    const user = setup("/model");
    const trigger = screen.getByRole("button", {
      name: `Details about ${topic}`,
    });
    await user.click(trigger);
    expect(screen.getByRole("dialog")).toBeVisible();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());
  });
  it.each([
    "architecture",
    "data",
    "flows",
    "requirements & tests",
    "decisions",
    "files",
    "review",
  ])("starts %s details with category controls", async (topic) => {
    const user = setup("/model");
    await user.click(
      screen.getByRole("button", { name: `Details about ${topic}` }),
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog.querySelector(".reference-intro")).toBeNull();
    expect(
      dialog.querySelector(
        '[role="tablist"], .mg-trace-buttons, .reference-picker',
      ),
    ).not.toBeNull();
  });
  it("defines each data model type before showing its example", async () => {
    const user = setup("/model");
    await user.click(
      screen.getByRole("button", { name: "Details about data" }),
    );
    const popup = within(screen.getByRole("dialog"));
    for (const [tab, title, definition] of [
      ["Entity", "What is an entity?", "An entity is a business concept"],
      [
        "Data Structure",
        "What is a data structure?",
        "A data structure defines a representation",
      ],
      [
        "Storage",
        "What is a storage mapping?",
        "A storage mapping records where",
      ],
    ]) {
      await user.click(popup.getByRole("tab", { name: tab }));
      expect(popup.getByRole("heading", { name: title })).toBeVisible();
      expect(
        popup.getByText((content) => content.startsWith(definition)),
      ).toBeVisible();
    }
  });
  it("connects external domain guidance to the model and its details", async () => {
    const user = setup("/model");
    expect(
      screen.getByRole("heading", { name: "C4-based architecture" }),
    ).toBeVisible();
    expect(
      screen.getByRole("heading", {
        name: "Code and domain knowledge, connected",
      }),
    ).toBeVisible();
    const diagram = within(
      screen.getByRole("group", { name: "Files diagram" }),
    );
    expect(
      diagram.queryByRole("button", { name: "Forge knowledge" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Example" }));
    await user.click(
      await diagram.findByRole("button", { name: "knowledge/" }),
    );
    expect(
      screen.getByText("Domain guidance lives in .forge/knowledge/."),
    ).toBeVisible();
    await user.click(screen.getByRole("tab", { name: "Vocabulary" }));
    await waitFor(() =>
      expect(
        diagram.queryByRole("button", { name: "knowledge/" }),
      ).not.toBeInTheDocument(),
    );
    await user.click(
      screen.getByRole("button", { name: "Details about files" }),
    );
    const popup = within(screen.getByRole("dialog"));
    await user.click(popup.getByRole("tab", { name: "Domain knowledge" }));
    expect(
      popup.getByText(".forge/knowledge/knowledge_access_guide.md"),
    ).toBeVisible();
  });
  it.each([
    [
      "files",
      "Generated view",
      "Ignore .forge/local/; keep authored model files in Git.",
    ],
    [
      "decisions",
      "Affected item",
      "Code: read_document, owned by the knowledge repository",
    ],
    [
      "review",
      "Review again",
      "A new review records commit B; earlier history remains available.",
    ],
  ])(
    "explains the selected connection in %s details",
    async (topic, button, explanation) => {
      const user = setup("/model");
      await user.click(
        screen.getByRole("button", { name: `Details about ${topic}` }),
      );
      const popup = within(screen.getByRole("dialog"));
      await user.click(popup.getByRole("tab", { name: button }));
      expect(popup.getByText(explanation)).toBeVisible();
      expect(popup.getByRole("tab", { name: button })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await user.keyboard("{ArrowLeft}");
      expect(popup.getAllByRole("tabpanel")).toHaveLength(1);
    },
  );
  it("navigates requirement categories with the shared keyboard tabs", async () => {
    const user = setup("/model");
    await user.click(
      screen.getByRole("button", {
        name: "Details about requirements & tests",
      }),
    );
    const popup = within(screen.getByRole("dialog"));
    expect(
      popup.getByRole("tablist", { name: "Requirement trace" }),
    ).toBeVisible();
    await user.click(popup.getByRole("tab", { name: "Specification" }));
    await user.keyboard("{ArrowRight}");
    expect(popup.getByRole("tab", { name: "Requirement" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(popup.getAllByRole("tabpanel")).toHaveLength(1);
  });
  it("explains selected flow steps and resets selection between flow levels", async () => {
    const user = setup("/model");
    await user.click(
      screen.getByRole("button", { name: "Details about flows" }),
    );
    const popup = within(screen.getByRole("dialog"));
    await user.click(
      popup.getByRole("button", {
        name: "Forge workspace helpers Check access and read",
      }),
    );
    expect(
      popup.getByText("Read from the JSON store only when access is allowed."),
    ).toBeVisible();
    await user.click(popup.getByRole("tab", { name: "Inside the API" }));
    expect(
      popup.getByRole("button", { name: "Request handler Accept the request" }),
    ).toHaveAttribute("aria-pressed", "true");
    await user.click(
      popup.getByRole("button", { name: "Access check Choose a path" }),
    );
    expect(
      popup.getByText(
        "Allowed → repository. Otherwise → access error, with no document content.",
      ),
    ).toBeVisible();
  });
  it("explores model connections and opens detailed reference on demand", async () => {
    const user = setup("/model");
    await user.click(screen.getByRole("tab", { name: "Example" }));
    const graph = within(
      screen.getByRole("group", { name: "Architecture diagram" }),
    );
    await user.click(
      graph.getByRole("button", { name: "Knowledge repository Component" }),
    );
    expect(
      screen.getByText(
        "Reads knowledge documents by ID within the caller’s project.",
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole("tab", { name: "C3 · Components" }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Details about architecture" }),
    );
    await user.click(screen.getByRole("tab", { name: "C3 · Components" }));
    expect(
      screen.getByRole("heading", { name: "Knowledge repository" }),
    ).toBeVisible();
    await user.keyboard("{ArrowRight}");
    expect(
      screen.getByRole("heading", { name: "read_document" }),
    ).toBeVisible();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await user.click(
      within(screen.getByRole("group", { name: "Flows diagram" })).getByRole(
        "button",
        { name: "Forge workspace helpers Container" },
      ),
    );
    expect(
      screen.getByRole("button", { name: "Request handler Component" }),
    ).toBeVisible();
    expect(
      within(screen.getByRole("group", { name: "Flows diagram" })).getByRole(
        "button",
        { name: "Forge workspace helpers Container" },
      ),
    ).toBeVisible();
    await user.click(
      within(screen.getByRole("group", { name: "Flows diagram" })).getByRole(
        "button",
        { name: "Forge workspace helpers Container" },
      ),
    );
    expect(
      screen.queryByRole("button", { name: "Request handler Component" }),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("group", { name: "Flows diagram" })).getByRole(
        "button",
        { name: "Forge workspace helpers Container" },
      ),
    ).toBeVisible();
    await user.click(
      within(screen.getByRole("group", { name: "Flows diagram" })).getByRole(
        "button",
        { name: "Forge workspace helpers Container" },
      ),
    );
    expect(screen.getByRole("button", { name: "Access denied" })).toBeVisible();
    for (const name of [
      "Request handler Component",
      "Access check Component",
      "Knowledge repository Component",
      "Access denied",
    ]) {
      const component = within(
        screen.getByRole("group", { name: "Flows diagram" }),
      ).getByRole("button", { name });
      await user.click(component);
      expect(component).toHaveAttribute("aria-pressed", "true");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    }
    expect(
      screen.getByText("Returns access denied without document content."),
    ).toBeVisible();
  });
  it("tracks the visible section after scrolling even when the URL hash names another section", async () => {
    setup("/model#data");
    for (const section of document.querySelectorAll(".mv-section")) {
      const top = section.id === "flows" ? 220 : -1200;
      const bottom = section.id === "flows" ? 900 : -500;
      vi.spyOn(
        section.querySelector("h2")!,
        "getBoundingClientRect",
      ).mockReturnValue({ top } as DOMRect);
      vi.spyOn(
        section.querySelector(".mv-canvas")!,
        "getBoundingClientRect",
      ).mockReturnValue({ bottom } as DOMRect);
    }
    fireEvent(document, new Event("scrollend"));
    await waitFor(() =>
      expect(
        within(
          screen.getByRole("navigation", { name: "Model guide sections" }),
        ).getByRole("link", { name: "Flows" }),
      ).toHaveAttribute("aria-current", "location"),
    );
    expect(
      within(
        screen.getByRole("navigation", { name: "Model guide sections" }),
      ).getByRole("link", { name: "Data" }),
    ).not.toHaveAttribute("aria-current");
  });
  it("ignores current-page links without changing location or scroll", async () => {
    const router = createMemoryRouter(
      [{ element: <App />, children: createRoutesFromElements(pageRoutes) }],
      { initialEntries: ["/product"] },
    );
    render(<RouterProvider router={router} />);
    const location = router.state.location;
    vi.mocked(window.scrollTo).mockClear();
    const user = userEvent.setup();
    await user.click(
      within(screen.getByRole("contentinfo")).getByRole("link", {
        name: "Product",
      }),
    );
    await user.click(
      within(
        screen.getByRole("navigation", { name: "Main navigation" }),
      ).getByRole("link", { name: "Product" }),
    );
    expect(router.state.location).toBe(location);
    expect(window.scrollTo).not.toHaveBeenCalled();
    router.dispose();
  });

  it("scrolls product section links without starting a page fade", async () => {
    const start = vi.fn();
    const original = Object.getOwnPropertyDescriptor(
      document,
      "startViewTransition",
    );
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: start,
    });
    const router = createMemoryRouter(
      [{ element: <App />, children: createRoutesFromElements(pageRoutes) }],
      { initialEntries: ["/product"] },
    );
    try {
      render(<RouterProvider router={router} />);
      await userEvent
        .setup()
        .click(screen.getByRole("link", { name: /^CLI A command/ }));
      expect(router.state.location.hash).toBe("#product-cli");
      expect(start).not.toHaveBeenCalled();
      expect(HTMLElement.prototype.scrollIntoView).toHaveBeenLastCalledWith({
        behavior: "smooth",
      });
    } finally {
      router.dispose();
      if (original)
        Object.defineProperty(document, "startViewTransition", original);
      else Reflect.deleteProperty(document, "startViewTransition");
    }
  });
  it("starts a native fade for links inside product route content", async () => {
    const start = vi.fn((update: () => Promise<void>) => {
      const finished = Promise.resolve().then(update);
      return {
        ready: Promise.resolve(),
        finished,
        updateCallbackDone: finished,
        skipTransition: vi.fn(),
      };
    });
    const original = Object.getOwnPropertyDescriptor(
      document,
      "startViewTransition",
    );
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: start,
    });
    const router = createMemoryRouter(
      [{ element: <App />, children: createRoutesFromElements(pageRoutes) }],
      { initialEntries: ["/product"] },
    );
    try {
      render(<RouterProvider router={router} />);
      await userEvent
        .setup()
        .click(screen.getByRole("link", { name: /Explore the Model/ }));
      await waitFor(() => expect(start).toHaveBeenCalledTimes(1));
      await screen.findByRole("heading", { name: /A model of your software/ });
    } finally {
      router.dispose();
      if (original)
        Object.defineProperty(document, "startViewTransition", original);
      else Reflect.deleteProperty(document, "startViewTransition");
    }
  });

  it("resets page navigation instantly without replacing the header", async () => {
    const user = setup("/model");
    const header = screen.getByRole("banner");
    await user.click(
      within(
        screen.getByRole("navigation", { name: "Main navigation" }),
      ).getByRole("link", { name: "Ownership" }),
    );
    expect(window.scrollTo).toHaveBeenLastCalledWith({
      top: 0,
      left: 0,
      behavior: "instant",
    });
    expect(screen.getByRole("banner")).toBe(header);
    expect(document.title).toBe("Forge: ownership");
  });
  it("keeps the homepage focused on the product and a single next step", () => {
    setup("/");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Build with agents.",
    );
    expect(screen.getByRole("link", { name: "Explore Forge" })).toHaveAttribute(
      "href",
      "/product",
    );
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(
      screen.getByRole("group", {
        name: "Forge connects requirements, architecture, decisions, agents, code, tests, run history and deployments",
      }),
    ).toBeVisible();
  });
  it("does not simulate an account when Supabase is unconfigured", async () => {
    const user = setup("/sign-in");
    await user.type(screen.getByLabelText("Email"), "owner@example.com");
    await user.click(
      screen.getByRole("button", { name: "Continue with Email" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "not configured",
    );
    expect(
      screen.queryByRole("button", { name: "Continue to Forge" }),
    ).not.toBeInTheDocument();
  });
  it("keeps installation panels mounted and copies only the selected method", async () => {
    const user = setup("/get-started");
    expect(
      screen.getByText(/ask the Forge maintainer for both/i),
    ).toBeVisible();
    expect(screen.getByText(/python -m pip install/)).toHaveTextContent(
      "forge_product_model-*.whl",
    );
    expect(
      screen.getByText(/automatic checks for configured environments/i),
    ).toBeVisible();
    const panels = screen.getAllByRole("tabpanel", { hidden: true });
    expect(
      screen.queryByRole("tab", { name: "Self-Hosted" }),
    ).not.toBeInTheDocument();
    for (const [tab, heading] of [
      ["Coding Agent", "Set up your coding agent"],
      ["CLI", "Set up your project"],
    ]) {
      await user.click(screen.getByRole("tab", { name: tab }));
      expect(screen.getAllByRole("tabpanel", { hidden: true })).toEqual(panels);
      expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
      await user.click(
        screen.getByRole("button", { name: "Copy Installation Steps" }),
      );
      expect(await navigator.clipboard.readText()).toContain(heading);
      expect(screen.getByRole("status")).toHaveTextContent("Copied");
      for (const panel of panels) {
        if (panel.getAttribute("data-state") === "inactive")
          expect(panel).toHaveAttribute("inert");
      }
    }
  });
  it("opens mobile navigation and closes it on route change", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Open Menu" }));
    await user.click(
      within(
        screen.getByRole("navigation", { name: "Mobile navigation" }),
      ).getByRole("link", { name: "Ownership" }),
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Your code and project data stay",
    );
    expect(
      screen.queryByRole("navigation", { name: "Mobile navigation" }),
    ).not.toBeInTheDocument();
  });
  it("does not treat an unauthenticated workspace as an account", () => {
    setup("/account");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Sign in to continue",
    );
    expect(screen.queryByLabelText("Project name")).not.toBeInTheDocument();
  });
  it("does not claim delivery when support is unavailable", () => {
    setup("/support");
    expect(screen.getByRole("status")).toHaveTextContent(
      "does not collect or send messages",
    );
    expect(
      screen.queryByRole("button", { name: /Send Message/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Your question")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Current Release Status" }),
    ).toHaveAttribute("href", "/status");
  });
  it("describes account-based terms and preserves mandatory rights without claiming incorporation", () => {
    setup("/terms");
    expect(
      screen.getByText(/prepared for Forge Software Services Pty Ltd/),
    ).toBeVisible();
    expect(
      screen.getByText(/rather than charging for each application/),
    ).toBeVisible();
    expect(
      screen.getByText(/Nothing in these terms excludes rights/),
    ).toBeVisible();
    expect(
      screen.queryByText(/covers one independently managed application/),
    ).not.toBeInTheDocument();
  });
  it("discloses providers, retained data and unavailable privacy request handling", () => {
    setup("/privacy");
    expect(screen.getByText(/Supabase provides identity/)).toBeVisible();
    expect(
      screen.getByText(/without a complete automated retention/),
    ).toBeVisible();
    expect(
      screen.getByText(/A verified privacy contact and process/),
    ).toBeVisible();
  });
  it.each([
    "/",
    "/product",
    "/sign-up",
    "/sign-in",
    "/support",
    "/account",
    "/model",
    "/ownership",
    "/get-started",
    "/pricing",
    "/privacy",
    "/terms",
    "/status",
    "/unknown",
  ])("renders %s with a complete footer", (path) => {
    setup(path);
    expect(screen.getByRole("heading", { level: 1 })).toBeVisible();
    expect(document.body).not.toHaveTextContent(
      /local prototype|local demonstration|demo|mock|simulat|planned capabilities|preview terms/i,
    );
    expect(screen.getByRole("contentinfo")).toHaveTextContent(
      `© ${new Date().getFullYear()} Forge`,
    );
  });
});

// @forge:test_case
// id: suite_apps_marketing_src_app_test_tsx
// name: App.test verification
// description: 'Render components or call browser helpers with mocked account/provider responses
//   and assert user-visible state and request behavior. Authored cases: displays fetched AUD amounts
//   for each billing interval; shows an unavailable state rather than a placeholder price on failure;
//   switches file diagrams immediately when reduced motion is requested; defines each data model
//   type before showing its example; connects external domain guidance to the model and its details;
//   navigates requirement categories with the shared keyboard tabs; explains selected flow steps
//   and resets selection between flow levels; explores model connections and opens detailed reference
//   on demand; tracks the visible section after scrolling even when the URL hash names another section;
//   ignores current-page links without changing location or scroll; starts a native fade for links
//   inside product route content; resets page navigation instantly without replacing the header;
//   connects impact, handoff and incomplete release evidence in the product example; switches the
//   walkthrough by keyboard and shows honest evidence; does not simulate an account when Supabase
//   is unconfigured; keeps installation panels mounted and copies only the selected method; opens
//   mobile navigation and closes it on route change; does not treat an unauthenticated workspace
//   as an account; discloses unavailable support delivery and draft legal boundaries.'
// component: component:commercial_site
// verifies: []
// @forge:end
