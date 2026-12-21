---
id: static_site_browser_policy
from: flow:install_open_source_forge
to: code:commercial_browser_security
---

Serve the public, static installation website on GitHub Pages with a restrictive HTML
Content-Security-Policy. Keep script and style sources on the same origin and disallow
embedded objects and foreign network requests. The local model viewer separately sends
its complete policy, including frame-ancestors, as an HTTP response header.

GitHub Pages cannot configure custom response headers. Browser policies delivered in HTML
cannot enforce frame-ancestors or X-Frame-Options, so framing the public static website
remains possible. The native ZAP gate retains those reports and accepts only alert
10020-1 and 10055-13 with its exact missing-frame-ancestors detail for this surface.
All other medium/high alerts fail; the viewer has no such allowance.

Owner: Forge maintainers. Revisit this decision if the website handles authentication,
user data or state-changing operations, or if hosting gains configurable response headers.
At that point require header-based framing protection before enabling those capabilities.
