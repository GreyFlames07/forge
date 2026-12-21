import { describe, expect, it } from "vitest";
import { browserSecurityHeaders } from "./browser-security";
describe("static browser policy", () => {
  it("permits own assets while denying foreign connections frames and objects", () => {
    const headers = browserSecurityHeaders();
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Content-Security-Policy"]).toContain("connect-src 'self'");
    expect(headers["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(headers["Content-Security-Policy"]).toContain("object-src 'none'");
    expect(headers["Content-Security-Policy"]).not.toContain("script-src *");
    expect(headers["Content-Security-Policy"]).not.toContain("unsafe-inline");
    expect(headers["Content-Security-Policy"]).toContain("style-src 'self'");
    expect(headers["Permissions-Policy"]).toContain("camera=()");
  });
});
// @forge:test_case
// id: coverage_apps_marketing_scripts_browser_security_test
// name: browser-security.test.ts verification
// description: Exercise the actual implementation and assert its observable outputs, rejected inputs
//   or missing-state behaviour.
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: marketing_unit
// covers:
// - subject: code:commercial_browser_security
//   types:
//   - unit.happy
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
