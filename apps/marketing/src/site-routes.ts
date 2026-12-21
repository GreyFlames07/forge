/** Shared public routes, used by the router and static entry-file generation. */
export const SITE_PATHS = {
  home: "/",
  product: "/product",
  model: "/model",
  ownership: "/ownership",
  install: "/get-started",
  source: "/open-source",
  support: "/support",
  terms: "/terms",
  privacy: "/privacy",
  status: "/status",
} as const;

export function siteAsset(path: string): string {
  return new URL(import.meta.env.BASE_URL + path, window.location.origin).href;
}
// @forge:code
// id: resolve_static_site_assets
// name: Resolve Static Site Assets
// description: Share the public route table with the build and resolve installer/metadata URLs against
//   the configured Pages base path instead of assuming the domain root.
// component: component:commercial_site
// symbol: siteAsset
// verification:
//   required: []
// @forge:end
