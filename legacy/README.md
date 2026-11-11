# Legacy implementation

`v3/` preserves the prior Forge package (3.1.2), including its existing V4-named schema and docs. Folder name describes the product baseline, not the model version.

Run `make legacy-install` and `make legacy-check` at repository root. Archived workflows under `v3/.github/` do not execute on GitHub. The active root CI validates the retained package; there is no automatic publishing workflow.

The reference skills submodule remains registered in root `.gitmodules` at its relocated path. Local caches, generated screenshots/builds and the original virtual environment are preserved here but ignored. The original environment is `.venv-previous/`; it is archival only because virtual environments are not safely relocatable. Create/use `v3/.venv/` for execution.
