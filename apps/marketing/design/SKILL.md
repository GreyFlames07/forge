---
name: forge-marketing-design
description: Design or refine Forge marketing pages using the restrained editorial style established by the user's full-page references. Use for the public product website, pricing, installation and signup experience, not the operational dashboard.
---
# Forge marketing design

Build long, calm scrolling pages. The reference is editorial minimalism: white ground, charcoal type, muted warm-grey secondary text, generous empty space, fine rules, quiet product illustrations, and a substantial charcoal footer. Minimalism means fewer words and stronger hierarchy, not omitted functionality.

## Composition
- Use a compact product header with the existing Forge logo on the left, product navigation, pricing, sign-in and one restrained primary CTA. Provide a keyboard-accessible mobile menu.
- Use a centered two-line homepage headline; use left-aligned editorial headlines on inner pages. Serif display type (Georgia or a similarly restrained face), sans-serif navigation and body. Headline second lines may be muted grey.
- Use the full available viewport width with balanced responsive side gutters. Do not cap the overall page shell at a fixed desktop width; constrain individual prose blocks for readability. Desktop sections typically have 120–180px of breathing room; mobile 64–88px. Use fluid type and widths.
- Keep hero supporting copy to roughly 25–40 words; sections to a short headline and one brief explanation. Put specifics in tables, tabs, accordions and installation steps. Do not put every feature in a rounded card.
- Use flat warm-grey panels, almost-square corners, hairline borders and little or no shadow. Dark buttons with white text. Avoid gradients, glass effects, bright badges, decorative dashboards and crowded metric strips.
- Illustrations should explain one thing: a model, a handoff, a release, a boundary. Favor original monochrome line drawings and quiet interactive diagrams. Distinguish concept illustrations from shipping product screenshots. Do not borrow the reference company's content, logos, statistics or certifications.
- Build a full-width charcoal footer with a short serif statement, product/navigation links and legible product, privacy, subscription and preview disclosures. Keep detailed disclaimers here or on linked detail pages rather than overwhelming the hero.

## Forge narrative
Lead with the project owner's benefit: understanding and directing software with their own agents, repository and infrastructure. Show an illustrative intent → model → build → verify → release walkthrough. Explain that agents maintain the model while people decide intent and consequential exceptions. Show customer data ownership and the separate commercial service clearly.

Provide product walkthrough, model, ownership, getting started, pricing and signup. Installation steps must distinguish proposed Forge commands from released installers. Pricing hypotheses must be labeled; do not invent a live offer or launch guarantee. Do not claim automatic correctness, universal agent compatibility, compliance certification or existing customers without evidence.

## Interaction and implementation
Use shadcn/ui primitives for forms, buttons, tabs, dialogs and disclosures; style them to match the page instead of importing a generic dashboard layout. Every link and CTA has a destination or an explicit simulated result. Mock auth and checkout must disclose simulation, support pending/success/error/cancel states and never collect payment-card details. Keep provider contracts separate from presentation so real auth and billing can replace them later. Never store passwords or pretend a mock session is secure authentication.

## Review
Check full pages at desktop and narrow mobile widths, not just the hero. Verify header/footer destinations, tab keyboard behavior, forms and their error paths, pricing selection, checkout cancellation, installation copy, mobile navigation and reduced-motion behavior. Maintain readable contrast, visible focus and meaningful illustration alternatives. Keep the local preview available when requested.

## Product clarity and clipping
Use the browser to inspect full pages and measure document overflow at narrow mobile, tablet and desktop widths. Inspect brand geometry inside its SVG viewBox, including stroke extents; a correctly sized image element does not prove the artwork itself is unclipped. Prefer a padded brand mark and real text over tightly cropped foreignObject exports. Keep header items from shrinking and keep dialogs scrollable on short viewports.

Bring a concrete product example into the first scrolling section. Show the affected source, the next agent’s checkpoint and an incomplete evidence state, with meaningful labels. Each graphic should answer a project-owner question. Avoid repeating anonymous nodes, checkmarks or terminal icons in place of product explanation. Preserve sparse editorial copy and distinguish illustrative concepts from implemented operational capabilities.

## Copy and decorative labels
Do not use eyebrows or underbrows anywhere on the marketing website. Omit decorative category labels, numbered kickers, straplines and captions above or below headings and sections. Start with the substantive heading; keep supporting prose only when it explains the product or the action. Keep functional field labels, evidence statuses and necessary disclosures, with detailed preview/legal disclosures in the footer or their dedicated pages. Do not use em dashes in website copy; use full stops, commas or colons instead.
