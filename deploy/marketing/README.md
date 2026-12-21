# GitHub Pages deployment

The public Forge website is a static Vite build. GitHub Pages hosts HTML, JavaScript,
CSS, `distribution.json` and `install.sh`; GitHub Releases hosts native platform
manifests and archives. No production Node service, database, account provider or
payment integration is required. Pricing, sign-in and account routes are removed.

## Live distribution

- Website: https://greyflames07.github.io/forge/
- Installation: https://greyflames07.github.io/forge/get-started/
- Supported release: https://github.com/GreyFlames07/forge/releases/latest
- Source: https://github.com/GreyFlames07/forge

Customers install the native bundle, not the retired PyPI packages or individual
model/CLI wheels. The current published application is Forge 4.0.2. Older releases
are retained as explicitly archived history; tags and assets are not repurposed.

## First deployment

1. Push the reviewed source to the intended public GitHub repository.
2. In repository Settings → Pages → Build and deployment, choose **GitHub Actions**.
3. Run `.github/workflows/pages.yml`, or push website changes to `main`.
   `configure-pages` supplies the actual base path, including custom-domain support.
4. Until a complete native release exists, the website explicitly shows the installer
   as unpublished and disables copying the installation command. No release URL or
   installer availability is fabricated.

## Release and updates

Create a stable release tag for the next application version (after `v4.0.2`) at the reviewed source revision. Run
`.github/workflows/release.yml` for that tag. The default prepares verified artifacts
without publication. Enable its **publish** input to publish after all verification
jobs pass: the workflow checks all four native archives/manifests, creates a draft,
uploads assets, publishes the release and then refreshes Pages via the reusable
workflow. Existing releases are not overwritten. Failed publication leaves a draft
for inspection; it does not promote a partial release.

The Pages build reads `/releases/latest` through GitHub's API. It validates that all
four manifests and matching archives belong to the published version before generating
static installer metadata. GitHub API credentials are build-only and are not included
in website output or forwarded to asset hosts. The installer uses the public
`https://github.com/OWNER/REPO/releases/latest/download` channel for install/upgrade.
SHA-256 validation and runtime staging precede switching the installed version.
Concurrent channel updates may cause a safe download failure; retry in that case.

A release published outside this workflow also triggers Pages. Publishing with the
workflow's GITHUB_TOKEN refreshes Pages explicitly through the reusable workflow,
without relying on token-generated events to trigger another workflow.

## Local builds and acceptance

`npm --prefix apps/marketing run build` creates `apps/marketing/dist`. Set
`FORGE_SITE_BASE=/forge/` for a project site, or `/` for a user site/custom domain.
The route table is shared by the router and static generator; each public route gets
its own `index.html`, and `404.html` handles unknown routes without SPA rewrites.
`FORGE_RELEASE_DIRECTORY` supplies validated manifest inputs, and
`FORGE_RELEASE_SOURCE` supplies the explicit public HTTPS release channel. With neither,
local builds remain honestly unpublished. `VITE_FORGE_SOURCE_URL` controls the source
repository link; the Pages workflow sets it from its actual repository identity.

Build tooling caches its pristine uv-managed interpreter under `.forge/local/release-python`
and installs dependencies only into a temporary copy; customers need neither uv nor Python.

`npm --prefix apps/marketing run test:static` builds and tests both base paths with a
strict local file server. It verifies all public routes at desktop/phone widths,
refreshes, in-app navigation, removed-page 404s and no API calls. `python scripts/verify_customer_install.py`
verifies the copied command against the real static build and a local release-asset
redirect fixture, then exercises the bundled dashboard, upgrade failures and
uninstall/reinstall preservation. The fixture substitutes GitHub hosting and signed
redirects; it does not claim a public Forge deployment exists.

GitHub Pages does not apply Cloudflare-style `_headers` files. Supported CSP directives
are embedded in the HTML; header-only directives such as `frame-ancestors` require
hosting support and are not claimed for Pages. No private project dashboard is hosted
on Pages: `forge launch` continues to run that dashboard on customer infrastructure.

## Avoid redundant CI cycles

Run the applicable local inventory and release preparation before publishing a tag.
Collect failures and fix them together. For unchanged source, resume only unfinished
jobs and retain successful native/cloud evidence; do not restart the whole matrix.
Internal wheels and `dist/release/release.json` are build-verification artifacts.
Only the native platform archives/manifests are advertised as customer downloads.
