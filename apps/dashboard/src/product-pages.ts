import { ListChecks, FlaskConical } from "lucide-react";
import type { PageSection } from "./pages";

/** Requirements and verification design belong to the model; runtime outcomes do not. */
export const productPages: PageSection[] = [{
  name: "Requirements", icon: ListChecks,
  points: ["Specifications, requirements and acceptance criteria with explicit scope and rationale.",
    "Requirement scope, rationale and criterion-to-test traceability."],
  children: [],
}, {
  name: "Testing", icon: FlaskConical,
  points: ["Browse test mappings by declared architecture scope and test type.", "Inspect environments, canonical CLI targets, source locations and missing mappings without execution results."],
  children: [],
}];
// @forge:code
// id: requirements_navigation
// name: Requirements navigation
// description: Expose authored requirements and verification design without runtime result pages.
// component: component:dashboard_workbench
// verification:
//   required: []
// @forge:end
