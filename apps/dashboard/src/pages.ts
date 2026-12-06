import { overviewPage, workPage, productPages } from "./product-pages";
import {
  GitBranch,
  Layers,
  Database,
  BookOpen,
  type LucideIcon,
} from "lucide-react";

export interface PageOutline {
  name: string;
  points: readonly string[];
  children?: PageOutline[];
}
export interface PageSection extends PageOutline {
  icon: LucideIcon;
  planRefs?: string[];
  children: PageOutline[];
}
const child = (name: string, ...points: string[]): PageOutline => ({
  name,
  points,
});

// Documentation views follow the glossary; lifecycle views follow the product plan.
// These are page outlines; model records and derived reverse links remain owned by the model engine.
export const modelPages: PageSection[] = [
  {
    name: "Architecture",
    icon: Layers,
    points: [
      "Nested boundaries for C1 System → C2 Containers → C3 Components → C4 Code, following declared ownership.",
      "Select a boundary to drill into its records; test cases remain specialized code, including tests without component ownership.",
      "Actors and external systems providing system context.",
      "Source locations, linked model records, and recorded review freshness.",
    ],
    children: [
      child(
        "Containers",
        "Owning system, kind, technology, responsibilities, and source roots.",
        "Owned components and container flows.",
        "Documented deployment arrangements; these do not establish observed deployment success.",
      ),
      child(
        "Components",
        "Owning container, optional parent component, and responsibilities.",
        "Interfaces, entrypoints, and input/output data structures.",
        "Child components, code, and component flows.",
      ),
    ],
  },
  {
    name: "Data",
    icon: Database,
    points: [
      "Entity-focused diagram and searchable table views with a shared structure inspector.",
      "Canonical structure fields, declared type references, storage mappings and unassigned structures.",
      "Ownership and references connect data to the C4 architecture.",
    ],
    children: [],
  },
  {
    name: "Decisions",
    icon: GitBranch,
    points: [
      "A from item → decision and reasoning → to item relationship, following the marketing diagram.",
      "Navigation in either direction between the two endpoints.",
      "Active and superseded decisions in one view, with replacement links and review metadata.",
    ],
    children: [],
  },
  {
    name: "Supporting documents",
    icon: BookOpen,
    points: [
      "A document reading view with its Markdown content and related model records.",
      "Filter by guide, runbook, glossary, explanation, or other without separate pages.",
      "Source locations, review metadata, and links to related decisions and requirements.",
    ],
    children: [],
  },
];

export const pages: PageSection[] = [
  overviewPage,
  workPage,
  ...modelPages,
  ...productPages,
];

export function flattenPages(items: PageOutline[]): PageOutline[] {
  return items.flatMap((item) => [item, ...flattenPages(item.children ?? [])]);
}

export const sidebarPages = pages;

// Preserve shared links to views now consolidated into one page.
export const consolidatedPages: Record<string, string> = Object.fromEntries([
  ...["Project management", "Maintenance"].map((name) => [name, "Work"]),
  ...["Specification documents", "Requirements", "Acceptance criteria", "Testing", "Coverage & mappings", "Model findings"].map((name) => [name, "Testing & validation"]),
  ...["Verification evidence", "Test execution"].map((name) => [name, "Test results"]),
  ...["Active decisions", "Superseded decisions"].map((name) => [name, "Decisions"]),
  ...["Guides", "Runbooks", "Glossaries", "Explanations", "Other documents"].map((name) => [name, "Supporting documents"]),
  ...["Environments", "Deployment history", "Deployment comparison", "Deploy & verify"].map((name) => [name, "Deployments"]),
]);

// @forge:code
// id: declare_dashboard_navigation
// name: Declare Dashboard Navigation
// description: Declare documentation navigation and preserve links consolidated into the verification
//   view.
// component: component:dashboard_workbench
// @forge:end
