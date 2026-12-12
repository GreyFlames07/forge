/** Keep Node-served HTML and Cloudflare Pages builds on the same browser policy. */
export function browserSecurityHeaders(supabaseUrl?: string) {
  if (!supabaseUrl)
    return {
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
      "X-Frame-Options": "DENY",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-src 'none'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
    };
  const authOrigin = new URL(supabaseUrl).origin;
  return {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Content-Security-Policy": `default-src 'self'; script-src 'self' https://js.stripe.com https://checkout.stripe.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.stripe.com; font-src 'self' data:; connect-src 'self' ${authOrigin} https://api.stripe.com https://checkout.stripe.com https://r.stripe.com; frame-src https://js.stripe.com https://checkout.stripe.com https://hooks.stripe.com; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'`,
  };
}
export function staticHeaders(supabaseUrl?: string) {
  return (
    "/*\n" +
    Object.entries({
      ...browserSecurityHeaders(supabaseUrl),
      "Strict-Transport-Security": "max-age=31536000",
    })
      .map(([name, value]) => `  ${name}: ${value}\n`)
      .join("")
  );
}

// @forge:code
// id: commercial_browser_security
// name: Commercial Browser Security
// description: Share a restrictive browser response policy between Express and static build output.
// component: component:commercial_http_api
// symbol: browserSecurityHeaders
// @forge:end
