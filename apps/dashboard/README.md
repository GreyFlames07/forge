# Forge architecture viewer

Local-only, read-only viewer for the repository's canonical Forge model. It starts on Architecture
and retains C1–C4 graphs, data, decisions, supporting documents and Requirements. Authored test
mappings describe verification design. Runtime results and factory controls are absent.

```sh
make cli-install
npm --prefix apps/dashboard ci
make dashboard-dev
```

Open `http://127.0.0.1:4174`. The project-specific `.forge.localhost` hostname also resolves to
loopback. `FORGE_MODEL_ROOT` selects another local repository; the default is Forge's self-model.
Installed users run `forge launch`. The native server binds `127.0.0.1`, rejects unrelated Host
headers, and refuses mutation methods. The browser requests only the local model endpoint.
There is no hosted backend, remote-source selector, account or connector to configure.

The model engine owns extraction, links and findings. UI builds contain assets without a project
snapshot. Refresh recrawls local files; failed refresh retains the previous model. Markdown is
untrusted data: raw HTML is skipped and remote images are shown as alt text.

`make dashboard-check` runs unit tests, native exporter checks, production build and Chromium
journeys at desktop/light and narrow/dark widths. Fixture-based browser checks support the real
local self-model journeys. UI primitives retain their upstream MIT licence.
