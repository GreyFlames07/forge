# AGENTS.md

**Project**: forge | **Language**: Python | **Package Manager**: Not detected

## Repository layout

- `packages/model/`: Forge model/extraction/validation.
- `packages/cli/` and `skills/`: Forge architecture/model CLI and canonical agent skills.
- `apps/dashboard/`: customer-hosted dashboard.
- `apps/marketing/`: static GitHub Pages website and native installer distribution; retained commercial modules are inactive history.
- `recipes/`: optional customer integration script/workflow templates.
- `contracts/`: historical execution and licensing contracts; model schemas stay in `packages/model/schemas/`.
- `deploy/`: Forge application deployment assets, separate from repository tooling in `scripts/`.
- `legacy/`: previous implementation; preserve behaviour unless intentionally fixing it.
- `docs/product-plan.md`: historical build plan; `.forge/knowledge/onboarding-readiness.md` defines current acceptance and `README.md` identifies the customer distribution.

Customer model files use `.forge/`. Preserve existing customer scripts and runtime data. Model reads never execute project code; explicit test/deploy commands transparently hand off to canonical scripts. Keep one source of truth for schemas and skills; bundle generated resources at build time.

Do not import legacy code into new runtime products. Extract reusable behaviour explicitly with tests. Agents maintain the model alongside code. Use isolated Forge workflow examples during development; Ostire is final customer acceptance only.

## Commands

- `make help`: show current product and explicit legacy targets.
- `make legacy-install`: create an isolated legacy environment and install development dependencies.
- `make legacy-check`: full retained-package verification.
- `make lint`, `make typecheck`, `make test`, `make compile`, `make build`, `make verify-package`, `make smoke-init`, `make check`: current product targets. Use explicit `make legacy-*` commands for archived validation.

Product CLI commands: `make cli-install` prepares its isolated environment; `make cli-check` runs lint, types, CLI tests, distribution builds, clean-wheel onboarding and self-model validation.

Product model commands: `make model-install` creates its isolated environment; `make model-check` runs model lint, types, tests, example/self-model crawls and distribution builds. Do not present successful legacy checks as product-model coverage.

`make product-check` runs the authoritative native check inventory in `.forge/checks.yaml`.
CI invokes IDs from that same inventory through `scripts/run_product_check.py`.
Functionality acceptance prioritizes connected infrastructure E2E on user-configured
targets. Mocked browser checks and separate API/database suites are supporting evidence,
not proof of a complete user flow. Forge's real local CLI environment is an appropriate
target for CLI journeys. Report missing infrastructure and substitutions explicitly.

## Code Style

### Python Conventions

- Use type hints on all function signatures
- Write docstrings for public functions and classes (Google style)
- Use virtual environments for dependency isolation
- Follow PEP 8 naming: `snake_case` for functions/variables, `PascalCase` for
  classes
- Prefer `pathlib.Path` over `os.path` for file operations
- Use `dataclasses` or `pydantic` for structured data

## Testing

- **Test Runner**: pytest
- Write tests for new functionality before marking tasks complete
- Run the full test suite before committing

## Git Workflow

- Use conventional commit messages (feat:, fix:, chore:, docs:)
- Create feature branches for new work
- Run tests and linting before committing

## Core Principles

- **Simplicity First**: Make every change as simple as possible. Impact minimal code.
- **No Laziness**: Find root causes. No temporary fixes. Senior developer standards.
- **Minimal Impact**: Changes should only touch what's necessary. Avoid introducing bugs.

## Architecture product boundary

Forge owns architecture, requirements and design. Do not restore factory dispatch, workers,
monitoring, result ingestion or execution controls in the viewer. `forge check` validates the static model only.
The local viewer is read-only. Authored test mappings are verification design, not runtime results.
Project-owned `.forge/scripts/test|deploy/<target>.sh` wrappers remain supported native interfaces.
External agents/CI invoke them through forge test/deploy; context only describes them. Test selection stays in
`.forge/checks.yaml`, with no Forge operation manifest, runner variables or result ingestion.
Retired source is preserved in `future-updates/factory/`, outside maintained runtime products.
