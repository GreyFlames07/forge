# Forge public website

The open-source website is a fully static Vite application for GitHub Pages. It has
no accounts, pricing or sign-in pages and no production API, database or billing
requirement. Native downloads are hosted on GitHub Releases.

- `npm ci`: install development dependencies.
- `npm run dev -- --port 4173 --strictPort`: local website development.
- `npm run build`: type-check and generate static route files, installer and metadata.
- `npm run preview`: preview the build locally; not a production hosting service.
- `npm test`: unit tests, including retained historical-module fixtures.
- `npm run test:browser`: responsive browser interaction checks.
- `npm run test:static`: strict static hosting checks at `/` and `/forge/`.

See [Pages deployment and releases](../../deploy/marketing/README.md) for base paths,
release inputs, publication and install acceptance. `.github/workflows/pages.yml`
builds and deploys the static site. No provider credentials are embedded in its output.

Historical account/billing modules and migrations remain inactive source history;
they are not routed or bundled into the public application. Existing remote account
and billing data has not been modified. Do not use their provisioning scripts to
prepare the GitHub Pages website.
