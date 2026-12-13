> Archived distribution: pre-4.0 Forge and its `ai-forge-cli` Python package
> are historical. The similarly named `forge-ai-cli` registry listing points elsewhere. Use the [current native installer](https://greyflames07.github.io/forge/get-started/).
> Old tags/assets remain available for reproducibility, not as supported installation instructions.

# Legacy implementation

`v3/` preserves the prior Forge package (3.1.2), including its existing V4-named schema and docs. Folder name describes the product baseline, not the model version.

Run `make legacy-install` and `make legacy-check` at repository root. Archived workflows under `v3/.github/` do not execute on GitHub. The archived-validation workflow runs only for legacy changes or manual dispatch; no legacy-package publishing workflow is active.

The reference skills submodule remains registered in root `.gitmodules` at its relocated path. Local caches, generated screenshots/builds and the original virtual environment are preserved here but ignored. The original environment is `.venv-previous/`; it is archival only because virtual environments are not safely relocatable. Create/use `v3/.venv/` for execution.
