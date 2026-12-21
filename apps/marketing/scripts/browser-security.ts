/** Restrict the static installation website to its own public assets. */
export function browserSecurityHeaders() {
  return {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-src 'none'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
  };
}
// @forge:code
// id: commercial_browser_security
// name: Static website browser policy
// description: Generate the self-origin static website policy without identity or payment services.
// component: component:commercial_site
// symbol: browserSecurityHeaders
// verification:
//   required: []
//   exceptions:
//   - type: unit.negative
//     reason: This record renders fixed or caller-supplied presentation without a validation or
//       rejection contract. Content/semantics are tested; access decisions and invalid-domain input
//       belong to callers.
//     owner: Forge maintainers
//     review_condition: The record gains input validation, permission logic, external I/O or a failure
//       branch.
// @forge:end
