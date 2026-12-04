import { LayoutDashboard, FlaskConical, Rocket, ListTodo } from "lucide-react";
import type { PageSection } from "./pages";

// MVP outlines describe intended views, not implemented execution controls.
export const overviewPage: PageSection = {
  name: "Overview",
  icon: LayoutDashboard,
  planRefs: ["D1", "D2", "D11"],
  points: [
    "Project identity, repository, modeled revision, actual commit, uncommitted changes, and target environment.",
    "Shared revision and environment selection, with search and contextual source references.",
    "Outstanding model discrepancies, review needs, and failed verification.",
    "Latest test evidence, observed deployments, and connected service status.",
    "Clear missing, stale, failed, and disconnected states.",
  ],
  children: [],
};

export const projectManagementPage: PageSection = {name: "Project management", icon: ListTodo, points: ["Model-linked tickets, existing coding-agent sessions and GitHub delivery."], children: []};

export const productPages: PageSection[] = [
  {
    name: "Testing & validation",
    icon: FlaskConical,
    planRefs: ["D1", "D4", "D5"],
    points: [
      "Requirements grouped by specification, with scope, rationale, and specification prose available in details.",
      "Expandable acceptance criteria with linked test cases and the coverage each test declares.",
      "Model validation findings and missing test mappings, distinct from failing tests.",
      "Available native test results and evidence tied to the exact revision, environment, and deployment.",
      "Missing, stale, or unavailable evidence stated explicitly; a test link alone does not establish success.",
    ],
    children: [{ name: "Test results", points: ["Recorded test outcomes, run controls and diagnostics."] }],
  },
  {
    name: "Deployments",
    icon: Rocket,
    planRefs: ["D1", "D4", "D5"],
    points: [
      "Deployments grouped or filtered by environment, with revision, artifact identity, endpoints, and observed health.",
      "Deployment history and comparisons within this page, with related verification evidence.",
      "Documented deployment arrangements distinguished from observed deployment status.",
      "Missing, stale, or disconnected observations identified explicitly.",
    ],
    children: [{ name: "Maintenance", points: ["Persistent observation, incident proposals and retained code/test evidence for maintainer review."] }],
  },
];

// @forge:code
// id: declare_product_outlines
// name: Declare Product Outlines
// description: Provide explicitly planned overview and deployment outlines without claiming implemented
//   execution controls.
// component: component:dashboard_workbench
// @forge:end
