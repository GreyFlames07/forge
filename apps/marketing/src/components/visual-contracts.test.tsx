import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { HeroTitle } from "./hero-title";
import { Illustration } from "./illustration";
import { ModelReference } from "./model-reference";
import { ProductToolkit } from "./product-toolkit";
import { legalPages } from "../lib/legal";
describe("static product and missing optional content", () => {
  it("renders provided headline lines and omits an absent optional line", () => {
    const { rerender } = render(<HeroTitle first="Model" second="Software"/>);
    expect(screen.getByRole("heading")).toHaveTextContent("Model Software");
    rerender(<HeroTitle first="Model"/>); expect(screen.queryByText("Software")).not.toBeInTheDocument();
  });
  it("keeps illustration fallbacks accessible for an unknown concept", () => {
    const { rerender } = render(<Illustration kind="model"/>);
    expect(screen.getByRole("img", {name:"model concept illustration"})).toBeVisible();
    rerender(<Illustration kind="unknown"/>); expect(screen.getByRole("img", {name:"unknown concept illustration"})).toBeVisible();
  });
  it("shows real model reference content and no invented details for an unknown topic", () => {
    const { rerender } = render(<MemoryRouter><ModelReference topic="architecture"/></MemoryRouter>);
    expect(screen.getByRole("tab",{name:/C1/})).toBeInTheDocument();
    rerender(<MemoryRouter><ModelReference topic="missing"/></MemoryRouter>); expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });
  it("describes the actual toolkit and local data legal boundary", () => {
    render(<MemoryRouter><ProductToolkit/></MemoryRouter>);
    expect(screen.getByRole("heading",{name:"What comes with Forge."})).toBeVisible();
    expect(JSON.stringify(legalPages)).toMatch(/local/i);
    expect(JSON.stringify(legalPages)).not.toMatch(/subscribe|credit card/i);
  });
});
// @forge:test_case
// id: coverage_apps_marketing_src_components_visual_contracts_test
// name: visual-contracts.test.tsx verification
// description: Exercise the actual implementation and assert its observable outputs, rejected inputs
//   or missing-state behaviour.
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: marketing_unit
// covers:
// - subject: code:render_model_reference
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:render_product_toolkit
//   types:
//   - unit.happy
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:render_commercial_hero_title
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:render_product_illustrations
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:commercial_legal_disclosures
//   types:
//   - unit.happy
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
