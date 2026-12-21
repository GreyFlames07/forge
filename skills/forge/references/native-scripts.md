# Native test and deployment entrypoints

Forge discovers and describes project-owned scripts. The existing coding agent, CI or external
factory (including OpenInspect) invokes them through `forge test/deploy` from its checkout. No Forge runner protocol,
operation manifest, run database or results API is involved. Read the script/help to understand
its target, arguments, prerequisites and effects; ordinary task authorization still applies.

## Discover, inspect, invoke

```sh
forge context --task "test context" --limit 8
forge context --scope .forge/scripts/test --json
forge model show code:canonical_test_context
forge test --environment local_process context -- --help
forge test --environment local_process context
```

Context's `scripts` group contains preferred CLI `command`/`help` argv and a low-level
`native_command` Bash argv for the same source script, `working_directory: "."`
and `path_base: "project_root"` (relative to the selected repository), operation, target, prerequisites, arguments and effects.
Invocation belongs to the caller: `forge test TARGET -- ARGS` / `forge deploy TARGET -- ARGS`
replace the CLI process with the native script. Output, signals and exit status remain native.
Targets are explicit; `--list` only lists existing files. No generic `forge run` is restored. A context lookup does not run a script or authorize a release.
Use native stdout/stderr, exit status and framework/provider reports to assess the actual result.
Keep those reports with native tools; authored test mappings are not execution outcomes.

For modeled live tests, the [verification contract](verification.md) additionally requires
`forge test --environment PROFILE TARGET -- ARGS` and a successful project-owned environment
preflight before handoff. Put the environment flag before the target. Static discovery and
`--list` remain passive; an explicit test invocation can run its declared preflight.

If no script is modeled, inspect the real `.forge/scripts/test/` and `.forge/scripts/deploy/`
directories and the project's existing Make/package/CI commands. Do not invent a command or assume
an unmodeled script's effects. Missing prerequisites are setup work, not a passing check.

## Forge's own checkout

| Entry point | Direct behavior |
|---|---|
| `forge test --list` / `forge deploy --list` | List canonical script targets without running them. |
| `forge test --environment local_process local -- --list` | Inspect native check definitions after environment preflight. |
| `forge test --environment local_process local -- CHECK_ID ...` | Run selected IDs; omit IDs for default checks, avoiding duplicate focused aliases. |
| `forge test --environment local_process local_system` | Run real CLI/HTTP conditional-enforcement, preflight and recovery checks. |
| `forge test --environment local_process context` | Run connected context/CLI/viewer acceptance. |
| `forge test --environment local_distribution install` | Build/test actual native installation in temporary homes; publish nothing. |
| `forge deploy local -- --port 4176` | Start/reuse only the read-only local viewer; print JSON URL/PID and `started`. |

The test entrypoint needs Bash/Python; selected inventory checks need the repository's configured
venvs, Node/npm/Playwright and other native prerequisites. Use README/Make help and `--list`.
Local startup needs the current Forge CLI environment and built dashboard assets. The viewer refuses a port belonging to another checkout, even when model IDs match. A caller should
clean up only a viewer it started (`started: true`), not an existing process it reused. A custom
`FORGE_PYTHON` selects a Python environment containing the current Forge code; no `FORGE_INPUT`,
`FORGE_OUTPUT_DIR`, `FORGE_RESULT` or `FORGE_RUN_ID` is required. The installed release may lag the
checkout; follow the development CLI guidance in the main skill.

## Author scripts for another project

Keep `.forge/scripts/test/<target>.sh` and `.forge/scripts/deploy/<target>.sh` as thin adapters
around established native tools. Resolve the repository from the script location; quote paths,
forward arguments as arrays, propagate native failures, document `--help` and make deployment
targets explicit. Keep CI/build/provider configuration at its native location. Do not add fake
success responses, generic remote execution, scheduling, credential handling or result ingestion.
`forge init` does not guess or generate executable scripts for an unknown project.

Describe each script beside its source with `@forge:code` and a real owning component. Include
its folder in that container's source roots and `.sh: ['#']` in crawler comment profiles. The
versioned `extensions.org.forge.script` metadata has one schema authority: the bundled model
schema's `native_script` definition. Supply `schema_version: 1.0.0`, `operation: test|deploy`,
`target`, `requires`, `arguments`, `effects` and `relates_to` model references. The target/operation
must match the actual canonical path. Relations connect scripts to affected components, containers,
flows or requirements. Examples in Forge's own `.forge/scripts` are real native entrypoints;
customer projects should delegate to their own tools, not copy Forge's check inventory.

`--json` formats target listings; executing a script streams its own output unchanged, including
any native JSON. Pass native formatting flags after `--`. Missing/escaping/symlinked targets fail
without execution. Model/context commands and the viewer never invoke scripts automatically.
