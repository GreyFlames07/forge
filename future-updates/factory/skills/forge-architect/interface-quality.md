# Interface quality and accessibility

## Design contract

For user-facing work, identify the actual actors, critical journeys, supported devices/input methods and existing design system. Reuse the product's typography, spacing, colour tokens and component primitives. Resolve material accessibility or interaction requirements during the normal interview, not after implementation.

Describe loading, empty, success, validation failure, permission denial, offline/retry and destructive-action states where applicable. Make consequences and recovery understandable. Define primary/secondary action hierarchy and place controls beside the content they affect. Preserve user input on recoverable errors. Resolve long names, localisation, zoom and narrow layouts rather than designing only the happy desktop screenshot.

Specify meaningful accessible names, semantic controls, label/error associations, keyboard order, focus entry/return for dialogs and menus, and announcement of asynchronous results. Do not rely on colour or pointer hover alone. Respect reduced motion and ensure contrast and control targets meet the project's chosen accessibility requirements. If a particular standard/version or compliance claim is needed, consult its authoritative requirements; do not infer compliance from a checklist.

## Build

Use native semantics or proven accessible primitives before custom interaction logic. A themed dropdown must work when open, not merely have a styled trigger. Account for disabled/pending state and repeated submissions. Use source labels and the project's casing convention rather than CSS that obscures incorrect copy.

Keep responsive layout rules resilient: shrinkable grid tracks, wrapping labels, consistent control heights and scroll containment for genuine wide content. Do not hide overflow to conceal clipped controls. Scope shared style changes and inspect their consumers.

## Verify

Inspect representative full pages and key states at narrow, intermediate and wide widths; include long content. Check actual page overflow, control alignment, dialog/menu bounds and keyboard navigation. Exercise focus trapping/return, Escape behaviour, labels, errors and status announcements. Include screen-reader checks for critical custom interactions when supported, and disclose unavailable assistive-technology verification.

Automated accessibility scans, DOM tests and screenshots are complementary: none alone proves usable interaction. Run a real browser journey with the actual application for consequential UI changes. Report observed viewport/theme/input coverage and remaining gaps; route implementation defects to build without weakening the UX criteria.

## Observable interface requirements

For applicable checks record the requirement, enforcement owner, evidence and verified/failed/unverified/not-applicable status with rationale.

| ID | Requirement |
|---|---|
| UI01 | Typography, spacing, colours, borders and component shapes follow the established design system; departures serve a functional purpose. |
| UI02 | Badges, labels, icons and decoration add useful information without obscuring the primary task. |
| UI03 | Italics, monospace, emojis and distinctive treatments have a semantic or product purpose and remain readable. |
| UI04 | Accent colours communicate consistent hierarchy or meaning; essential information does not rely on colour alone. |
| UI05 | Icons for equivalent concepts remain consistent and understandable. |
| UI06 | Nested surfaces and corners render without clipping, gaps or inconsistent geometry. |
| UI07 | Text and controls remain legible against their backgrounds in every supported theme and state. |
| UI08 | Headlines and labels wrap without clipping, lost meaning or broken layouts across supported widths and text sizes. |
| UI09 | Alignment and spacing make relationships between content and controls clear. |
| UI10 | Changing numbers remain easy to compare and do not cause distracting layout movement. |
| UI11 | Content density supports the task without crowding controls or unnecessarily hiding essential actions below the viewport. |
| UI12 | Primary features and actions are discoverable and distinguishable from secondary actions. |
| UI13 | Headlines, labels and action copy accurately describe content, consequences and benefits. |
| UX01 | The on-screen keyboard does not prevent seeing, editing or submitting the active input. |
| UX02 | Targets can be reliably selected with supported input methods and meet the project's chosen accessibility requirements. |
| UX03 | Text scaling and zoom preserve content, meaning and access to controls. |
| UX04 | Every supported theme preserves readability, control distinctions and state meaning. |
| UX05 | Critical journeys support keyboard use, meaningful accessible names, visible focus and appropriate focus entry/return. |
| UX06 | Validation and asynchronous outcomes are available to assistive technology and associated with relevant controls. |
| UX07 | Empty states explain why content is absent and offer an appropriate next action where available. |
| UX08 | Errors explain the problem and recovery without disclosing sensitive internals. |
| UX09 | Loading states truthfully distinguish pending work from failure; progress claims reflect actual progress. |
| UX10 | Repeated activation cannot accidentally repeat effects; pending operations are communicated. UI disabling supplements server-side idempotency, never replaces it. |
| UX11 | Preferences persist for their intended scope and restore consistently across supported sessions/devices. |
| UX12 | Pending, successful, failed and uncertain outcomes remain distinguishable, including after interruption. Never report success for a simulated or unsent operation. |
| UX13 | Equivalent navigation and interaction patterns behave consistently. |
| UX14 | Recoverable failures preserve user input and provide a safe retry or continuation path. |
