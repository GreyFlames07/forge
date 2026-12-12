# Forge Dashboard

## Current UI scope

The shared top bar keeps a GitHub connection control on every page. Its popover
shows the served checkout's branch/commit and worker synchronization state, with
native GitHub reconnect and explicit update checks for supported cloud workers.
Pending consent continues polling across page navigation. Local checkout details
remain available without claiming verified GitHub access or offering worker login.
Work no longer repeats the checkout banner in its page content.

Architecture is a read-only React Flow context view backed by the configured repository's canonical model snapshot. It displays named system, actor and external-system nodes; selection shows their authored details. Double-clicking the system (or pressing Enter while it is focused) opens Containers.

Containers starts in No flow mode, with all containers visible and no arrows. Its searchable crawler-backed flow selector sits beside the findings summary; No flow also clears an active selection. Flow changes fade old connections, animate card geometry and viewport fitting, then reveal the new connections. Reduced-motion preferences disable the layout animation. All owned containers and referenced external systems remain visible. Selecting a flow filters its arrows and reserves dedicated ports and routing lanes, expanding the layout to fit the flow. Crossings use line breaks rather than false junctions. Pan and zoom remain available when the full graph is too large to read at once. The Flow details button displays the trigger, outcomes, steps and branches in the details panel. Connections come only from explicit next steps and parallel branches in the crawled system's container flows. It does not infer dependencies from names or technology. Pan, zoom, fit and model refresh remain available. Failed refreshes retain the prior snapshot with an error.

Data, Decisions, Supporting documents and Testing & validation expose model views. Overview summarizes model, test and deployment evidence. Test results and Deployments show recorded evidence and can invoke configured local checks. Project management provides local ticket and agent handoff workflows. Appearance controls are in the sidebar. React Flow provides diagrams.

Theme switching uses a small surface-color fade. Page transitions animate independent panes, and reduced-motion preferences disable both effects.

## Retained model infrastructure

Read-only Forge model browser using shadcn `sidebar-07`. All interactive controls use shadcn components. Warm neutral theme tokens, flat borders without shadows, and the orange accent `#ff8054` are shared by light and dark mode.

## Run locally

```sh
python3 -m venv packages/model/.venv
packages/model/.venv/bin/python -m pip install -e './packages/model[dev]'
npm --prefix apps/dashboard ci
npm --prefix apps/dashboard exec -- playwright install chromium
make dashboard-dev
make dashboard-check
```

Preview: http://forge.forge.localhost:4174 (also http://127.0.0.1:4174). Vite prints the project-specific Forge URL on startup. The hostname uses the normalized project folder name under `.forge.localhost`; the server remains bound to loopback and requires same-origin actions. The default preview and build source is this Forge repository and its hydrated `.forge` model. Set `FORGE_MODEL_ROOT` to inspect another repository; set it to the absolute `examples/forge_workspace` path to view the runnable example.

To inspect another local Forge repository, set `FORGE_MODEL_ROOT` to its absolute path before starting Vite. `FORGE_MODEL_PYTHON` optionally selects an isolated Python executable with the model package dependencies installed. Both settings are server-side; a browser request cannot change the target repository or command.

## Model connection

`server/model-plugin.ts` exposes a read-only `/forge-model.json` endpoint during development. It proxies to the packaged CLI server, which calls the shared model engine. Requests to the endpoint recrawl the configured checkout. The C1 page requests it when opened and refreshed. Model compilation is owned by the CLI server. Extraction failures produce a visible error and retry action; failed refreshes preserve the prior snapshot with an explicit warning.

The engine owns schema validation, relationships, source identity, findings, and freshness. `src/data.ts` only projects its versioned envelope into presentation rows. Counts and hierarchy come from the returned records. Source previews are limited to paths in engine-produced locations, checked through the model engine's safe repository reader, and bounded per file and in total. Source is displayed as text and never executed or injected as HTML.

Validation findings remain visible, including partially documented models. Missing sections, unavailable source, absent review metadata and disconnected execution are explicit. No revisions, run results, deployments or reviews are fabricated.

Production builds contain UI assets only. Local model requests read current working
files through the local CLI server. Cloud dashboard sources are deferred in
`future-updates/cloud-dashboard`. See [deployment instructions](../../deploy/dashboard/README.md).

## Validation

`make dashboard-check` runs C1 graph and interaction tests, remaining page-outline/navigation/theme tests, Python exporter/source-boundary tests, TypeScript and production build. C1 coverage includes declared context projection, node inspection, malformed/unsupported snapshots, missing systems, retry, and failed refresh retaining prior data. Diagram geometry, pan/zoom and responsive layout are verified in the browser. Legacy checks are not counted as Forge coverage.

UI primitives and the mobile hook originate from the official [upstream registry](https://ui.shadcn.com/r/styles/new-york-v4/sidebar-07.json), with its MIT license retained alongside the components.


Architecture is the system-context landing page. Double-click its system node (or
press Enter on the focused node) to open Containers. A single click selects details.
Containers shows the configured model's owned containers with kind, technology,
responsibilities and source roots. Its directional connections come only from
explicit next-step links in declared container flows; no dependency is inferred
from layout. The sidebar also provides direct access to Containers.


### Flow inspection interactions

Arrow badges identify source and destination steps. Selecting a handoff moves the
stronger source and lighter destination outlines through the inspector and scrolls
both into view when their combined span fits. Longer jumps keep the source at the
top; ending markers select only the final step. Scrolling is confined to the inspector.
New container selections reset its scroll position.

Flow changes retain outgoing handles until their arrows finish fading, then remove
them. Layout, zoom and highlight animations respect reduced motion. The flow picker
starts with No flow, preserving every container while hiding connections.

### MVP viewer state and evidence

Page, flow, record, inspector mode and highlighted step/handoff are encoded in the URL.
Page and flow changes create browser history entries; inspection changes update the
current entry. Reload restores the current inspection, and Back/Forward restores
previous pages and flows. Outline pages remain available.

The findings summary opens a shadcn evidence sheet with related/all diagnostics,
severity counts, snapshot repository/revision/tree state, and read-only source
previews supplied by the bounded exporter. Related findings include nested step
references and directly linked records. Missing previews are explicit; the browser
never requests an arbitrary source path. Repository provenance exposes its basename,
not the absolute local path.

Step titles in the inspector select their owning container and highlight incident
handoffs. Automatic layout uses a readable minimum zoom; oversized graphs can be
panned, while Fit diagram explicitly shows the entire model. Initial placement is
immediate, subsequent card/camera movements ease over 360ms, and arrows fade around
the layout change. Reduced-motion behavior remains supported.

A synthetic stress fixture exercises 24 containers, six external systems and 300
flows, including conditional handoffs and routes spanning multiple rows. This checks
record retention and card avoidance, not arbitrary graph planarity or production
runtime performance.

Viewer polish: refreshing a valid selection preserves the current camera even when
model geometry changes; a removed selected record resets framing. Missing flows,
steps and handoffs in shared URLs are cleared with a dismissible notice, using
history replacement rather than adding another broken history entry. Clicking an
off-screen sidebar step minimally pans its card into view at the existing zoom;
already-visible cards do not move the camera. The picker distinguishes No flow
selected from No flows documented.

### Data page verification

The Data diagram fits the complete model on initial load and resize, including
separate lanes for recursive structure references. Table mode follows the selected
record into Entities, Unassigned structures, or All structures as appropriate.

`make dashboard-check` includes the Chromium regression suite, or run it separately
with `make dashboard-browser-test`. It starts an isolated Vite server on port 4185
and supplies deterministic model snapshots; it does not use the interactive preview
on port 4174. Browser tests use real React Flow/SVG rendering to check recursive
relationships, label collisions, complete framing, a 40-entity model, resizing,
keyboard selection, view switches and refresh recovery. Desktop light and narrower
dark/reduced-motion configurations run in CI. Install Chromium once using the command
above (use `playwright install --with-deps chromium` on Linux CI).

### Local access screens

The local dashboard exposes only the appearance toggle in its footer. Access controls, profile, sign-in and sign-out routes are not registered; old links fall back to Overview. Hosted screen components are preserved in `future-updates/cloud-dashboard` for future review. There is no client flag that enables authentication.

Before enabling hosted authentication, connect a trusted server-side identity/session service, protect model and source endpoints, enforce workspace permissions on the server, and implement session invalidation for sign out. No client flag enables authentication in this build.

### Decisions explorer

Decisions reads the same model snapshot as Architecture and Data. Its React Flow chart deduplicates current model records and renders each decision as a labelled, directed connection. Dagre lays out shared endpoints, cycles, self-links and parallel decisions. Selecting a record highlights its incoming and outgoing decisions; Focus record shows that neighbourhood and Show all restores the graph. These links express design reasoning, not runtime execution or inferred transitive influence. The matrix groups decisions by source rows and target columns, including multiple decisions between the same pair. Both views share selection, search and active/superseded filters.

Record details show connected decisions and bounded source previews. Unresolved live endpoints remain visible. Superseded endpoints show historical references as unavailable rather than substituting a current record; historical snapshot navigation is not implemented. Automatic chart framing preserves readable zoom for larger models; pan or use Fit diagram to see the whole chart.

Supporting documents renders canonical `Document.content` Markdown in a reading pane
beside an in-page, collapsible source-folder tree. Search covers names, source paths
and content; type filters preserve the open document. Selection is shareable via
`document` and browser history. A compact summary card holds document type, review status and related records. Related records open a readable detail preview; the document itself is rendered directly in the reading pane. The file tree meets the page edges without an extra enclosing card.
Raw HTML is skipped, remote images are represented by alt text, and only HTTP(S)
links are opened; repository file access stays in the bounded source inspector.

The shared top header holds the compact Model information menu, page view controls,
filters and refresh action. The information menu opens findings, snapshot/review
details and the selected source; outline pages expose model-wide information too.

Page navigation reuses the last validated in-memory model snapshot. Refresh model
explicitly reloads it; navigation itself does not recrawl the repository. Lazy page
modules warm after initial render, and header controls retain stable labels.

### Testing and validation

Testing & validation brings specifications, nested requirements and acceptance criteria together with code-owned test cases. Requirements and Test cases offer search and mapping-gap filters; Findings exposes crawler diagnostics with record inspection. The shared inspector traces each criterion to its authored test coverage description and source. Selection and view are URL-addressable. Test mappings describe intended coverage only: this snapshot does not carry execution results, so the page never infers pass/fail or release readiness.

The default verification Graph view has three sections: Acceptance criteria, E2E flows and Unit testing. A keyboard-accessible vertical icon rail switches sections. Component flows are nested within E2E flows: an icon button on containers with explicit expansions opens their component flows, and a back button returns to the parent flow. System displays all scoped requirements, criteria counts and their test links as a map. Flow levels reuse the architecture diagrams with explicit step-to-test branches; Code tests displays the container/component/code ownership tree. The inspector separates exact test mappings from component ownership. Missing path classifications, signature contracts and execution evidence are shown as gaps, never inferred from names or graph proximity. Reduced-motion preferences disable the vertical sliding animation.

Verification inspectors use record-specific views: full requirement statements/rationale link to criteria and tests; criteria link to their parent requirement and individual test coverage; test cases show their own authored description, file/symbol, criteria coverage and review/extension metadata. The test description is independent of its verification-link explanations.

Verification tables complement the graph: Flows expands E2E flows into steps and explicit component-flow expansions; Unit tests expands containers into components and code. Search retains matching ancestry. Test links open the full test inspector, and component-owned tests are distinguished from explicit code coverage. Findings remain in the shared model-information menu; legacy findings-view URLs fall back to Graph.

Contract structure previews are derived separately from authored definitions during dashboard export. Referenced JSON Schema documents use the same repository boundary and source-size budget as other previews. JSON Pointer anchors, local refs, properties, required flags, arrays, objects, enums and nullable primitive types are displayed; recursive, external and unsupported conditional/composition features produce explicit notices. No remote schema is fetched and no preview claims native-schema validation. Older snapshots without previews need re-exporting to show contract fields.

### Deployments

Deployments groups container deployment declarations by environment, with search, endpoint links, a detail inspector and navigation back to architecture. Containers without deployment entries remain visible as unmapped. Environment and target selection are URL-addressable. Refresh failures retain the last validated snapshot.

The model snapshot currently supplies configuration, not runtime health observations. Health, deployed revision and deployment history therefore remain explicitly unobserved; the source revision is only the modeled revision. Live health requires separately exported evidence tied to a container, environment and observation time. The page does not probe arbitrary endpoints or infer service health from configuration.

### Evidence and navigation

Overview keeps the model, deployment and testing panels. Current-source test
evidence precedes mapping coverage; stale, missing and unreadable results remain
explicit. Service checks show their recorded age and expiry rather than implying
continuous health or a deployed revision. Work retains Workspace, Board and List
with readable titles, secondary identifiers and next steps. Architecture inspectors
provide explicit drill-down and source actions, including when flows are absent.
Data distinguishes an undocumented shape from an explicitly empty field list.
Decisions starts with the selected relationship; Show all persists in the URL.
Supporting document filenames wrap, and Test results separates current-source
outcomes from retained historical results without deleting failures.
Deployments keeps its diagram and a readable, environment-scoped service list;
either surface selects the same target details and dated observations.
