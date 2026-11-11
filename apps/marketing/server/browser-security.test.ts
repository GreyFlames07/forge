import { describe, expect, it } from "vitest";
import { browserSecurityHeaders, staticHeaders } from "./browser-security";

describe("static browser security", () => {
  it("ships the server policy on every static route with the configured auth origin", () => {
    const headers = staticHeaders("https://auth.example/path");
    expect(headers).toMatch(/^\/\*\n/);
    for (const [key, value] of Object.entries(browserSecurityHeaders("https://auth.example"))) {
      expect(headers).toContain(`  ${key}: ${value}\n`);
    }
    expect(headers).toContain("frame-ancestors 'none'");
    expect(headers).toContain("https://auth.example ");
    expect(headers).not.toContain("/path");
    expect(headers).not.toContain("script-src 'self' 'unsafe-inline'");
  });
});

// @forge:test_case
// id: commercial_browser_security_test
// name: Static Browser Security
// description: Check static response policy parity, framing protection and the configured authentication origin.
// verifies: []
// @forge:end
