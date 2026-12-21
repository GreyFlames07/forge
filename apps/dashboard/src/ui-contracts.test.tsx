import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Alert, AlertTitle, AlertDescription } from "./components/ui/alert";
import { Avatar, AvatarFallback } from "./components/ui/avatar";
import { Badge } from "./components/ui/badge";
import { Breadcrumb, BreadcrumbList, BreadcrumbItem, BreadcrumbPage } from "./components/ui/breadcrumb";
import { Button } from "./components/ui/button";
import { Card, CardTitle, CardContent } from "./components/ui/card";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "./components/ui/collapsible";
import { Command, CommandInput, CommandList, CommandItem, CommandEmpty } from "./components/ui/command";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "./components/ui/dropdown-menu";
import { Input } from "./components/ui/input";
import { Popover, PopoverTrigger, PopoverContent } from "./components/ui/popover";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "./components/ui/select";
import { Separator } from "./components/ui/separator";
import { Sheet, SheetTrigger, SheetContent, SheetTitle, SheetDescription } from "./components/ui/sheet";
import { SidebarProvider, useSidebar } from "./components/ui/sidebar";
import { Skeleton } from "./components/ui/skeleton";
import { Table, TableBody, TableRow, TableCell } from "./components/ui/table";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./components/ui/tabs";
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from "./components/ui/tooltip";
import { cn } from "./lib/utils";

describe("presentation primitive semantics", () => {
  it("preserves accessible content, supplied classes and native table semantics", () => {
    render(<><Alert><AlertTitle>Failure</AlertTitle><AlertDescription>Retry</AlertDescription></Alert>
      <Badge className="custom">Draft</Badge><Card><CardTitle>Model</CardTitle><CardContent>Content</CardContent></Card>
      <Breadcrumb><BreadcrumbList><BreadcrumbItem><BreadcrumbPage>Architecture</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb>
      <Separator decorative={false}/><Skeleton data-testid="skeleton" className="custom"/>
      <Table><TableBody><TableRow><TableCell>Stored</TableCell></TableRow></TableBody></Table>
    </>);
    expect(screen.getByRole("alert")).toHaveTextContent("FailureRetry");
    expect(screen.getByText("Draft")).toHaveClass("custom");
    expect(screen.getByLabelText("breadcrumb")).toHaveTextContent("Architecture");
    expect(screen.getByRole("separator")).toBeInTheDocument();
    expect(screen.getByTestId("skeleton")).toHaveClass("custom");
    expect(screen.getByRole("table")).toHaveTextContent("Stored");
    expect(cn("p-2", false, "p-4")).toBe("p-4");
    expect(cn(undefined, null, false)).toBe("");
  });
});

describe("native control acceptance and disabled rejection", () => {
  it("allows enabled actions and suppresses disabled button and input actions", () => {
    const click = vi.fn(), change = vi.fn();
    const { rerender } = render(<><Button onClick={click}>Save</Button><Input aria-label="Name" onChange={change}/></>);
    fireEvent.click(screen.getByText("Save"));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Forge" } });
    expect(click).toHaveBeenCalledTimes(1); expect(change).toHaveBeenCalledTimes(1);
    rerender(<><Button disabled onClick={click}>Save</Button><Input disabled aria-label="Name" onChange={change}/></>);
    fireEvent.click(screen.getByText("Save"));
    expect(click).toHaveBeenCalledTimes(1); expect(screen.getByLabelText("Name")).toBeDisabled();
  });
  it("toggles collapsible content while a disabled trigger stays closed", () => {
    const { rerender } = render(<Collapsible><CollapsibleTrigger>Details</CollapsibleTrigger><CollapsibleContent>Inside</CollapsibleContent></Collapsible>);
    expect(screen.queryByText("Inside")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Details")); expect(screen.getByText("Inside")).toBeVisible();
    rerender(<Collapsible open={false} disabled><CollapsibleTrigger>Details</CollapsibleTrigger><CollapsibleContent>Inside</CollapsibleContent></Collapsible>);
    fireEvent.click(screen.getByText("Details")); expect(screen.queryByText("Inside")).not.toBeInTheDocument();
  });
  it("renders the selected tab and prevents selecting disabled content", () => {
    render(<Tabs defaultValue="a"><TabsList><TabsTrigger value="a">First</TabsTrigger><TabsTrigger value="b" disabled>Denied</TabsTrigger></TabsList><TabsContent value="a">Allowed panel</TabsContent><TabsContent value="b">Forbidden panel</TabsContent></Tabs>);
    expect(screen.getByText("Allowed panel")).toBeVisible(); fireEvent.click(screen.getByText("Denied"));
    expect(screen.getByText("Denied")).toBeDisabled(); expect(screen.queryByText("Forbidden panel")).not.toBeInTheDocument();
  });
});

describe("overlay open and closed contracts", () => {
  it("keeps popover and sheet content absent when closed and exposes it when opened", () => {
    const { rerender } = render(<><Popover open={false}><PopoverTrigger>Popover</PopoverTrigger><PopoverContent>Popover body</PopoverContent></Popover><Sheet open={false}><SheetTrigger>Sheet</SheetTrigger><SheetContent><SheetTitle>Inspector</SheetTitle><SheetDescription>Details</SheetDescription></SheetContent></Sheet></>);
    expect(screen.queryByText("Popover body")).not.toBeInTheDocument(); expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    rerender(<><Popover open><PopoverTrigger>Popover</PopoverTrigger><PopoverContent>Popover body</PopoverContent></Popover><Sheet open><SheetTrigger>Sheet</SheetTrigger><SheetContent><SheetTitle>Inspector</SheetTitle><SheetDescription>Details</SheetDescription></SheetContent></Sheet></>);
    expect(screen.getByText("Popover body")).toBeInTheDocument(); expect(screen.getByRole("dialog", { name: "Inspector" })).toBeVisible();
  });
  it("renders menu items only while open and preserves item denial", () => {
    const { rerender } = render(<DropdownMenu open={false}><DropdownMenuTrigger>Menu</DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem disabled>Delete</DropdownMenuItem></DropdownMenuContent></DropdownMenu>);
    expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();
    rerender(<DropdownMenu open><DropdownMenuTrigger>Menu</DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem disabled>Delete</DropdownMenuItem></DropdownMenuContent></DropdownMenu>);
    expect(screen.getByRole("menuitem")).toHaveAttribute("aria-disabled", "true");
  });
  it("shows selected values and rejects disabled select triggers", () => {
    const { rerender } = render(<Select value="model"><SelectTrigger aria-label="Record"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="model">Model</SelectItem></SelectContent></Select>);
    expect(screen.getByRole("combobox")).toHaveTextContent("Model");
    rerender(<Select disabled value="model"><SelectTrigger aria-label="Record"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="model">Model</SelectItem></SelectContent></Select>);
    expect(screen.getByRole("combobox")).toBeDisabled();
  });
  it("does not expose tooltip content in the closed state", () => {
    const { rerender } = render(<TooltipProvider><Tooltip open={false}><TooltipTrigger>Help</TooltipTrigger><TooltipContent>Help body</TooltipContent></Tooltip></TooltipProvider>);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    rerender(<TooltipProvider><Tooltip open><TooltipTrigger>Help</TooltipTrigger><TooltipContent>Help body</TooltipContent></Tooltip></TooltipProvider>);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Help body");
  });
});

describe("selection fallback and provider boundaries", () => {
  it("provides a fallback when no avatar image is available", () => {
    render(<Avatar><AvatarFallback>FF</AvatarFallback></Avatar>);
    expect(screen.getByText("FF")).toBeVisible(); expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
  it("filters commands and exposes an empty result without an invented selection", () => {
    render(<Command><CommandInput aria-label="Find"/><CommandList><CommandEmpty>No matches</CommandEmpty><CommandItem>Architecture</CommandItem></CommandList></Command>);
    expect(screen.getByRole("option")).toHaveTextContent("Architecture");
    fireEvent.change(screen.getByLabelText("Find"), { target: { value: "missing" } });
    expect(screen.getByText("No matches")).toBeVisible(); expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });
  it("toggles sidebar state and rejects use outside its provider", () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => <SidebarProvider>{children}</SidebarProvider>;
    const { result } = renderHook(() => useSidebar(), { wrapper });
    expect(result.current.open).toBe(true); act(() => result.current.toggleSidebar()); expect(result.current.open).toBe(false);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try { expect(() => renderHook(() => useSidebar())).toThrow("SidebarProvider"); } finally { log.mockRestore(); }
  });
});
// @forge:test_case
// id: coverage_apps_dashboard_src_ui_contracts_test
// name: ui-contracts.test.tsx verification
// description: Exercise the actual implementation and assert its observable outputs, rejected inputs
//   or missing-state behaviour.
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:dashboard_ui_primitives_alert
//   types:
//   - unit.happy
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_avatar
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_badge
//   types:
//   - unit.happy
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_breadcrumb
//   types:
//   - unit.happy
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_button
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_card
//   types:
//   - unit.happy
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_classes
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_collapsible
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_command
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_dropdown_menu
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_input
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_popover
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_select
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_separator
//   types:
//   - unit.happy
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_sheet
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_sidebar
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_skeleton
//   types:
//   - unit.happy
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_table
//   types:
//   - unit.happy
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_tabs
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_ui_primitives_tooltip
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
