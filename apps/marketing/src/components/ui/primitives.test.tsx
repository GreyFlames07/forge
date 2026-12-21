import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "./accordion";
import { Button } from "./button";
import { Checkbox } from "./checkbox";
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription } from "./dialog";
import { Input } from "./input";
import { Label } from "./label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./tabs";
import { cn } from "../../lib/utils";

describe("marketing control contracts", () => {
  it("forwards enabled actions and preserves disabled button input and checkbox states", () => {
    const click = vi.fn(), change = vi.fn();
    const { rerender } = render(<><Button onClick={click}>Install</Button><Label htmlFor="name">Name</Label><Input id="name" onChange={change}/><Checkbox aria-label="Agree"/></>);
    fireEvent.click(screen.getByText("Install")); fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Forge" } });
    fireEvent.click(screen.getByRole("checkbox"));
    expect(click).toHaveBeenCalledTimes(1); expect(change).toHaveBeenCalledTimes(1); expect(screen.getByRole("checkbox")).toBeChecked();
    rerender(<><Button disabled onClick={click}>Install</Button><Label htmlFor="name">Name</Label><Input disabled id="name"/><Checkbox disabled aria-label="Agree"/></>);
    fireEvent.click(screen.getByText("Install")); expect(click).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Name")).toBeDisabled(); expect(screen.getByRole("checkbox")).toBeDisabled();
    expect(cn("p-2", false, "p-4")).toBe("p-4"); expect(cn(null, undefined)).toBe("");
  });
  it("opens accordion content while disabled items stay closed", () => {
    render(<Accordion type="single" collapsible><AccordionItem value="ok"><AccordionTrigger>Details</AccordionTrigger><AccordionContent>Available</AccordionContent></AccordionItem><AccordionItem value="denied" disabled><AccordionTrigger>Disabled</AccordionTrigger><AccordionContent>Unavailable</AccordionContent></AccordionItem></Accordion>);
    expect(screen.queryByText("Available")).not.toBeInTheDocument(); fireEvent.click(screen.getByText("Details"));
    expect(screen.getByText("Available")).toBeVisible(); fireEvent.click(screen.getByText("Disabled")); expect(screen.queryByText("Unavailable")).not.toBeInTheDocument();
  });
  it("shows only the selected panel and rejects a disabled tab", () => {
    render(<Tabs defaultValue="a"><TabsList><TabsTrigger value="a">Overview</TabsTrigger><TabsTrigger value="b" disabled>Disabled</TabsTrigger></TabsList><TabsContent value="a">Visible</TabsContent><TabsContent value="b">Hidden</TabsContent></Tabs>);
    expect(screen.getByText("Visible")).toBeVisible(); fireEvent.click(screen.getByText("Disabled")); expect(screen.queryByText("Hidden")).not.toBeInTheDocument();
  });
  it("keeps closed dialogs absent and supplies the open dialog accessible name", () => {
    const { rerender } = render(<Dialog open={false}><DialogTrigger>Open</DialogTrigger><DialogContent><DialogTitle>Install</DialogTitle><DialogDescription>Instructions</DialogDescription></DialogContent></Dialog>);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    rerender(<Dialog open><DialogTrigger>Open</DialogTrigger><DialogContent><DialogTitle>Install</DialogTitle><DialogDescription>Instructions</DialogDescription></DialogContent></Dialog>);
    expect(screen.getByRole("dialog", { name: "Install" })).toHaveAccessibleDescription("Instructions");
  });
});
// @forge:test_case
// id: coverage_apps_marketing_src_components_ui_primitives_test
// name: primitives.test.tsx verification
// description: Exercise the actual implementation and assert its observable outputs, rejected inputs
//   or missing-state behaviour.
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: marketing_unit
// covers:
// - subject: code:commercial_ui_primitives_accordion
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:commercial_ui_primitives_button
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:commercial_ui_primitives_checkbox
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:commercial_ui_primitives_classes
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:commercial_ui_primitives_dialog
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:commercial_ui_primitives_input
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:commercial_ui_primitives_label
//   types:
//   - unit.happy
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:commercial_ui_primitives_tabs
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:commercial_test_environment
//   types:
//   - unit.happy
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
