import { usePageMorph } from "./use-page-morph";
import { ProjectPage } from "./project-page";
import { OverviewPage } from "./overview-page";
import { useHeaderTransition } from "./use-header-transition";
import { HeaderActions } from "./header-actions";
import { OutlineModelInformation } from "./model-evidence";
import { useURLValue } from "./url-state";
import { lazy, Suspense, useDeferredValue, useEffect, useState } from "react";
const C1Page = lazy(() =>
  import("./c1-page").then((module) => ({ default: module.C1Page })),
);
const DocumentsPage = lazy(() => import("./documents-page").then((module) => ({ default: module.DocumentsPage })));
const DecisionsPage = lazy(() => import("./decisions-page").then((module) => ({ default: module.DecisionsPage })));
const DeploymentsPage = lazy(() => import("./deployments-page").then(module => ({ default: module.DeploymentsPage })));
const MaintenancePage = lazy(() => import("./maintenance-page").then(module => ({ default: module.MaintenancePage })));
const TestingPage = lazy(() => import("./testing-page").then(module => ({ default: module.TestingPage })));
const DataPage = lazy(() => import("./data-page").then((module) => ({ default: module.DataPage })));
import {
  Moon,
  Sun,
  ChevronRight,
} from "lucide-react";
import { pages, sidebarPages, consolidatedPages, type PageOutline } from "./pages";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuAction,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";

function OutlineNavigation({
  items,
  selected,
  onSelect,
}: {
  items: PageOutline[];
  selected: PageOutline;
  onSelect: (page: PageOutline) => void;
}) {
  return items.map((item) => (
    <SidebarMenuSubItem key={item.name}>
      <SidebarMenuSubButton
        asChild
        className="w-full translate-x-0 pl-8"
        isActive={selected.name === item.name}
      >
        <button
          type="button"
          aria-current={selected.name === item.name ? "page" : undefined}
          onClick={() => onSelect(item)}
        >
          <span>{item.name}</span>
        </button>
      </SidebarMenuSubButton>
      {item.children?.length ? (
        <SidebarMenuSub className="mr-0 ml-3 px-1">
          <OutlineNavigation
            items={item.children}
            selected={selected}
            onSelect={onSelect}
          />
        </SidebarMenuSub>
      ) : null}
    </SidebarMenuSubItem>
  ));
}

// @forge:component
// id: dashboard_workbench
// name: Dashboard Workbench
// description: Navigate live architecture, data, decisions, documents and verification views alongside explicit product outlines.
// container: container:dashboard_browser
// responsibilities:
// - Present live read-only C1 model context and page outlines without execution controls.
// @forge:end
// @forge:code
// id: render_workbench
// name: Render Workbench
// description: Route model views and explicit product outlines, preserve URL selections and manage appearance.
// component: component:dashboard_workbench
// symbol: App
// @forge:end
export default function App() {
  // Warm lazy page chunks after the first paint, avoiding a blank toolbar on navigation.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void Promise.allSettled([import("./c1-page"), import("./data-page"), import("./decisions-page"), import("./documents-page"), import("./testing-page"), import("./deployments-page")]);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  const [headerActions, setHeaderActions] = useState<HTMLDivElement | null>(
    null,
  );
  const [pageName, setPageName] = useURLValue("page", pages[0].name, true);
  // Preserve old view-switch and proposal links without adding a Back-loop redirect.
  useEffect(() => {
    const url = new URL(window.location.href);
    const oldView = url.searchParams.get("deploymentView");
    const legacyReview = pageName === "Deployments" && url.searchParams.has("review");
    if (!oldView && !legacyReview) return;
    if (pageName === "Deployments" && (oldView === "maintenance" || legacyReview))
      url.searchParams.set("page", "Maintenance");
    url.searchParams.delete("deploymentView");
    window.history.replaceState(window.history.state, "", url);
    window.dispatchEvent(new PopStateEvent("popstate", {state: {forgeNavigation: true}}));
  }, [pageName]);
  // Preserve links created before results had its own page.
  useEffect(() => {
    const url = new URL(window.location.href);
    const oldSection = url.searchParams.get("testingSection");
    if (!oldSection) return;
    url.searchParams.delete("testingSection");
    window.history.replaceState(window.history.state, "", url);
    if (pageName === "Testing & validation" && oldSection === "results") setPageName("Test results");
  }, [pageName, setPageName]);
  const headerTransition = useHeaderTransition(pageName);
  const displayedPageName = useDeferredValue(headerTransition.page);
  const flatten = (entries: PageOutline[]): PageOutline[] => entries.flatMap((entry) => [entry, ...flatten(entry.children ?? [])]);
  const allPages = flatten(pages);
  const page = allPages.find((entry) => entry.name === (consolidatedPages[displayedPageName] ?? displayedPageName)) ?? pages[0];
  const pageRoot = usePageMorph(page.name);
  const setPage = (next: PageOutline) => setPageName(next.name);
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      return localStorage.getItem("forge-dashboard-theme") === "dark"
        ? "dark"
        : "light";
    } catch {
      return "light";
    }
  });
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("theme-transition");
    root.classList.toggle("dark", theme === "dark");
    root.dataset.theme = theme;
    try {
      localStorage.setItem("forge-dashboard-theme", theme);
    } catch {
      /* Appearance works without storage. */
    }
  }, [theme]);
  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                tooltip="Forge"
                aria-label="Forge"
                onClick={() => setPage(pages[0])}
              >
                <div className="forge-mark flex size-10 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-white group-data-[collapsible=icon]:size-8">
                  <svg
                    className="h-9 w-8 group-data-[collapsible=icon]:h-7 group-data-[collapsible=icon]:w-6"
                    viewBox="-12 -8 152 196"
                    aria-hidden="true"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="8"
                    strokeLinejoin="round"
                  >
                    <path d="M4 11.5 64 51.5 4 91.5ZM124 11.5 64 51.5 124 91.5Z" />
                    <path
                      d="M54 86.5h20v55H54z"
                      fill="var(--sidebar-primary)"
                    />
                    <circle
                      cx="64"
                      cy="156.5"
                      r="15"
                      fill="var(--sidebar-primary)"
                    />
                    <circle
                      cx="64"
                      cy="51.5"
                      r="42.5"
                      fill="var(--sidebar-primary)"
                    />
                  </svg>
                </div>
                <span className="forge-wordmark">Forge</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent className="sidebar-scroll">
          <SidebarMenu className="p-2">
            {sidebarPages.map((item) => (
              <Collapsible
                key={item.name}
                asChild
                defaultOpen={item.name === "Architecture" || item.name === "Testing & validation" ||
                  (item.name === "Deployments" && (pageName === "Maintenance" || new URLSearchParams(window.location.search).get("deploymentView") === "maintenance" || new URLSearchParams(window.location.search).has("review")))}
                className="group/section"
              >
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip={item.name}
                    isActive={page.name === item.name}
                    aria-current={page.name === item.name ? "page" : undefined}
                    onClick={() => setPage(item)}
                  >
                    <item.icon />
                    <span>{item.name}</span>
                  </SidebarMenuButton>
                  {item.children.length > 0 && (
                    <>
                      <CollapsibleTrigger asChild>
                        <SidebarMenuAction
                          aria-label={`Toggle ${item.name} subpages`}
                        >
                          <ChevronRight className="group-data-[state=open]/section:rotate-90" />
                        </SidebarMenuAction>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <SidebarMenuSub className="mx-0 translate-x-0 border-0 px-0">
                          <OutlineNavigation
                            items={item.children}
                            selected={page}
                            onSelect={setPage}
                          />
                        </SidebarMenuSub>
                      </CollapsibleContent>
                    </>
                  )}
                </SidebarMenuItem>
              </Collapsible>
            ))}
          </SidebarMenu>
        </SidebarContent>
        <SidebarFooter className="shrink-0 border-t bg-sidebar">
          <SidebarMenu>
            <SidebarMenuItem><SidebarMenuButton tooltip={theme === "dark" ? "Light mode" : "Dark mode"} onClick={() => setTheme((current) => current === "dark" ? "light" : "dark")}>
              {theme === "dark" ? <Sun /> : <Moon />}<span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
            </SidebarMenuButton></SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header data-tools-exiting={headerTransition.exiting || undefined} className="dashboard-header sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b bg-background px-4">
          <SidebarTrigger />
          <Separator
            orientation="vertical"
            className="data-[orientation=vertical]:h-4"
          />
          <h1 className="shrink-0 text-lg font-medium">{page.name}</h1>
          <HeaderActions onHost={setHeaderActions} requestedPage={pageName}>
            {!["Project management", "Overview", "Architecture", "Containers", "Components", "Data", "Decisions", "Supporting documents", "Testing & validation", "Test results", "Deployments", "Maintenance"].includes(page.name) && <OutlineModelInformation  />}
          </HeaderActions>
        </header>
        <main ref={pageRoot}
          className={`min-w-0 ${page.name === "Supporting documents" ? "documents-page" : "p-4 md:p-6"} ${["Project management", "Overview", "Architecture", "Containers", "Components", "Data", "Decisions", "Supporting documents", "Testing & validation", "Test results", "Deployments", "Maintenance"].includes(page.name) ? "context-page" : ""}`}
          aria-label={
            ["Project management", "Overview", "Architecture", "Containers", "Components", "Data", "Decisions", "Supporting documents", "Testing & validation", "Test results", "Deployments", "Maintenance"].includes(page.name)
              ? `${page.name} page`
              : `${page.name} page`
          }
        >
          {page.name === "Project management" ? <ProjectPage headerActions={headerActions} /> : page.name === "Overview" ? <OverviewPage headerActions={headerActions} onNavigate={setPageName} /> : page.name === "Maintenance" ? <Suspense fallback={<p role="status">Loading maintenance…</p>}><MaintenancePage /></Suspense> : page.name === "Deployments" ? <Suspense fallback={<p role="status">Loading deployments…</p>}><DeploymentsPage headerActions={headerActions}/></Suspense> : ["Testing & validation", "Test results"].includes(page.name) ? <Suspense fallback={<p role="status">Loading verification model…</p>}><TestingPage headerActions={headerActions} resultsView={page.name === "Test results"} onNavigate={setPageName} /></Suspense> : page.name === "Supporting documents" ? <Suspense fallback={<p role="status">Loading documents…</p>}><DocumentsPage headerActions={headerActions} /></Suspense> : page.name === "Decisions" ? <Suspense fallback={<p role="status">Loading decisions…</p>}><DecisionsPage theme={theme} headerActions={headerActions} /></Suspense> : page.name === "Data" ? <Suspense fallback={<p role="status">Loading data model…</p>}><DataPage theme={theme} headerActions={headerActions} /></Suspense> : ["Architecture", "Containers", "Components"].includes(page.name) ? (
            <Suspense fallback={<p role="status">Loading system context…</p>}>
              <C1Page
                theme={theme}
                headerActions={headerActions}
                mode={page.name === "Components" ? "components" : page.name === "Containers" ? "containers" : "context"}
                onOpenComponents={(containerId) => {
                  const url = new URL(window.location.href);
                  url.searchParams.set("page", "Components");
                  url.searchParams.set("container", containerId);
                  for (const key of ["record", "flow", "details", "step", "handoff"]) url.searchParams.delete(key);
                  window.history.pushState({}, "", url);
                  window.dispatchEvent(new PopStateEvent("popstate"));
                }}
                onOpenArchitecture={() => setPage(sidebarPages.find((section) => section.name === "Architecture")!)}
                onOpenContainers={() => {
                  const url = new URL(window.location.href);
                  const owner = url.searchParams.get("container");
                  url.searchParams.set("page", "Containers");
                  for (const key of ["record", "flow", "details", "step", "handoff"]) url.searchParams.delete(key);
                  if (page.name === "Components" && owner) url.searchParams.set("record", owner);
                  window.history.pushState({}, "", url);
                  window.dispatchEvent(new PopStateEvent("popstate"));
                }}
              />
            </Suspense>
          ) : (
            <ul className="max-w-2xl list-disc space-y-4 pl-5 text-sm leading-7 text-muted-foreground">
              {page.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          )}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
