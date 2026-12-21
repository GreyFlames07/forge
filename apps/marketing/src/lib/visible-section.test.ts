import { describe, expect, it } from "vitest";
import { visibleSection } from "./visible-section";

describe("visible model section", () => {
  it("keeps the current section while the next heading only peeks into view", () => {
    expect(
      visibleSection(
        [
          { id: "data", top: 100, bottom: 700 },
          { id: "flows", top: 850, bottom: 1400 },
        ],
        160,
        900,
        "data",
      ),
    ).toBe("data");
  });
  it("switches when the next section occupies more of the reading area, in either direction", () => {
    const bounds = [
      { id: "data", top: -400, bottom: 250 },
      { id: "flows", top: 400, bottom: 1000 },
    ];
    expect(visibleSection(bounds, 160, 900, "data")).toBe("flows");
    expect(
      visibleSection(
        [
          { id: "data", top: 180, bottom: 700 },
          { id: "flows", top: 850, bottom: 1400 },
        ],
        160,
        900,
        "flows",
      ),
    ).toBe("data");
  });
  it("retains selection in whitespace and on equal visibility", () => {
    expect(
      visibleSection(
        [{ id: "data", top: -500, bottom: 100 }],
        160,
        900,
        "data",
      ),
    ).toBe("data");
    expect(
      visibleSection(
        [
          { id: "data", top: 160, bottom: 460 },
          { id: "flows", top: 600, bottom: 900 },
        ],
        160,
        900,
        "flows",
      ),
    ).toBe("flows");
  });
});
// @forge:test_case
// component: component:commercial_site
// description: 'Render components or call browser helpers with mocked account/provider responses
//   and assert user-visible state and request behavior. Authored cases: keeps the current section
//   while the next heading only peeks into view; switches when the next section occupies more of
//   the reading area, in either direction; retains selection in whitespace and on equal visibility.'
// id: suite_apps_marketing_src_lib_visible_section_test_ts
// name: visible-section.test verification
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: marketing_unit
// covers:
// - subject: code:track_visible_model_section
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
