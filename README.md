# Forge

Forge is the architecture and model layer for software. Keep requirements, design decisions,
C1–C4 architecture, data and flows connected to source code in one understandable model.
Explore it in the local read-only viewer or export scoped context for your existing coding agent.
Forge is local-only: repository files, a local CLI and a loopback viewer; no hosted backend,
remote project connector, account or worker.

Forge owns architecture, requirements and design. Coding agents, software factories, CI and
hosting platforms own implementation, execution and operations. Authored test-case mappings
express verification design; Forge does not ingest or display runtime test/deployment results.

## Use Forge

```sh
forge init --agent codex
forge doctor
forge check
forge launch
forge context --task "Find the design for the change" --limit 12
forge model show requirement:your_requirement
forge model export --format json
forge context --task "Design the change" --scope system:project
```

Model files live under `.forge/`: individual containers/flows/entities use YAML; individual
requirements and decisions use Markdown. Specifications reference requirements by ID; criteria
stay with their requirement. Source annotations stay beside implementation. Schemas are
canonical in `packages/model/schemas/`, and agent guidance is canonical in `skills/`. Generated
package resources are copied only at build time. See [CLI commands](packages/cli/README.md).

## Development

```sh
make model-install
make cli-install
make model-check
make cli-check
make dashboard-check
```

Use Node 24 for the dashboard and static marketing site. `make product-check` runs the authoritative
repository check inventory in `.forge/checks.yaml`; customer `forge check` validates only the model.
Connected distribution checks also need `uv`, Python 3.12 for native bundles, Chromium
(`npm --prefix apps/dashboard exec -- playwright install chromium`), Java 17 and ZAP 2.17.1.
On Linux, `python scripts/install_zap.py /tmp/forge-zap-tools` installs the pinned scanner;
set `FORGE_ZAP_EXECUTABLE` to its printed launcher. On macOS an installed ZAP app is detected.
Missing infrastructure fails rather than substituting mocks. See the
[verification design](.forge/knowledge/verification-design.md) for workloads, focused commands
and the public static site's documented framing limitation.
The original Forge model and graphs remain the basis of the viewer. No OpenInspect or LoopForge
runtime is embedded. Stock external factories can consume Forge context independently.

## Scope change

Forge 4.0.5 is a breaking scope reduction. Work queues,
agent dispatch, script/test/deploy runners, cloud workers, account pairing, monitoring and results
views have been retired from the maintained product. Their source, tests and superseded model
records are preserved in [the historical archive](future-updates/factory/README.md).
Existing customer files, credentials, runtime history and installed releases are not deleted,
stopped or upgraded by this source change. Retired CLI commands fail rather than executing work.

The public website remains static, and native installer/lifecycle utilities remain account-free.
[Architecture scope](.forge/knowledge/model-first-scope.md) defines the current boundary.

## Agent reading workflow

`forge context` returns a compact index of relevant files, requirements and decisions, with
locations, reasons and explicit truncation. Read the listed files or use `forge model show REF`
for one full record. `--task` uses local lexical matching; use native file search for unmapped code.
Legacy authoring remains readable. Preview migration with `forge model migrate-layout --json`;
apply with the returned digest and `--write --expected-digest DIGEST`. Originals are backed up locally.

## Native tests and local startup

External agents and software factories can use the canonical scripts through the unified CLI:

```sh
forge test --list
forge test context
forge deploy local -- --port 4176
```

`forge test --list` lists script targets; `forge test local -- --list` lists native checks.
Tests delegate to the single `.forge/checks.yaml` inventory. Local deployment only starts/reuses
the read-only loopback viewer and prints URL/PID/`started`; it does not deploy a hosted service.
Scripts work from any CWD when invoked by their actual path. Context discovery returns relevant
script argv, targets, prerequisites, arguments and effects from source annotations. No runner
variables, operation manifest, jobs or result ingestion are required. See
[the native script guide](skills/forge/references/native-scripts.md).

## Native release downloads

GitHub Releases publishes one verified runtime archive and checksum manifest for each of
macOS Apple Silicon, macOS Intel, Linux arm64 and Linux x86-64. The website installer and
`forge upgrade` use the latest complete stable release. The release workflow runs native
install/upgrade/uninstall acceptance on each target before publication, downloads only those
four platform artifacts and rejects unexpected files or mismatched checksums.

Version 4.0.3 was a local development installation; 4.0.4 was an unpublished validation
candidate. Public release 4.0.5 advances both that
installation and the previous public 4.0.2 runtime to the architecture-focused CLI. Native
release and website publication remain protected by their existing environment approvals.

The viewer binds loopback without reverse DNS, so offline or slow hostname infrastructure
cannot delay startup. Release verification retains its bounded readiness checks.

## Test-support verification

Forge 4.0.9 keeps test helpers discoverable without requiring tests of those helpers.
Conventional test paths infer test support; `code.role: test_support` supports other locations,
and `code.role: implementation` preserves normal verification in a test directory. Test-to-product
mappings and production criteria remain enforced. The Testing view labels test support explicitly.
