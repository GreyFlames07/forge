import type { Plugin } from 'vite';

/** Prevent repository-authored documents from making third-party image/font requests. */
export function hostedPolicy(): Plugin {
  return {
    name: 'forge-hosted-content-policy',
    apply: 'build',
    transformIndexHtml() {
      return [{ tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' }, { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'" }, injectTo: 'head-prepend' }];
    },
  };
}

// @forge:code
// id: restrict_hosted_content
// name: Restrict Hosted Content
// description: Inject a build-time content policy restricting remote connections to GitHub and blocking
//   remote document media.
// component: component:cli_dashboard
// @forge:end
