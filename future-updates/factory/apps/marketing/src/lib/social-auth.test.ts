import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ exchange: vi.fn(), oauth: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      exchangeCodeForSession: mocks.exchange,
      signInWithOAuth: mocks.oauth,
    },
  }),
}));
beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("VITE_SUPABASE_URL", "https://auth.example");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  mocks.exchange
    .mockReset()
    .mockResolvedValue({ data: { session: {} }, error: null });
  mocks.oauth.mockReset().mockResolvedValue({ error: null });
});
describe("OAuth boundary", () => {
  it("exchanges a single-use PKCE code once even with repeated callback mounts", async () => {
    const { completeSocialSignIn } = await import("./accounts");
    await Promise.all([
      completeSocialSignIn("one-use-code"),
      completeSocialSignIn("one-use-code"),
    ]);
    expect(mocks.exchange).toHaveBeenCalledTimes(1);
  });
  it("uses a fixed same-origin redirect and requests Microsoft email", async () => {
    const { startSocialSignIn } = await import("./accounts");
    await startSocialSignIn("azure", "https://evil.example");
    expect(mocks.oauth).toHaveBeenCalledWith({
      provider: "azure",
      options: {
        redirectTo: window.location.origin + "/auth/callback",
        scopes: "email",
      },
    });
    expect(sessionStorage.getItem("forge.auth.cycle")).toBe("monthly");
  });
  it("rejects callbacks that fail to establish a session", async () => {
    mocks.exchange.mockResolvedValue({ data: { session: null }, error: null });
    const { completeSocialSignIn } = await import("./accounts");
    await expect(completeSocialSignIn("invalid")).rejects.toThrow(
      "Sign-in could not be completed",
    );
  });
});

// @forge:test_case
// id: suite_apps_marketing_src_lib_social_auth_test_ts
// name: social-auth.test verification
// description: 'Render components or call browser helpers with mocked account/provider responses
//   and assert user-visible state and request behavior. Authored cases: exchanges a single-use PKCE
//   code once even with repeated callback mounts; uses a fixed same-origin redirect and requests
//   Microsoft email; rejects callbacks that fail to establish a session.'
// component: component:commercial_site
// verifies: []
// @forge:end
