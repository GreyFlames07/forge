PYTHON ?= python3
LEGACY_DIR := legacy/v3
LEGACY_TARGETS := lint typecheck test compile build verify-package smoke-init check

.DEFAULT_GOAL := help
.PHONY: help legacy-install $(LEGACY_TARGETS) $(addprefix legacy-,$(LEGACY_TARGETS))

help:
	@echo "Forge: https://greyflames07.github.io/forge/ (see README.md)"
	@echo "make check / product-check - current product inventory"
	@echo "make legacy-install  - prepare the archived development environment"
	@echo "make legacy-check    - verify the archived package"
	@echo "make marketing-dev / marketing-check - static public website"
	@echo "make model-install / model-check - product model schemas, extraction and validation"
	@echo "make cli-install / cli-check - Forge architecture and model CLI"
	@echo "make product-check - all product checks from .forge/checks.yaml (not legacy)"

.PHONY: product-check
product-check:
	$(PYTHON) scripts/run_product_check.py

legacy-install:
	$(PYTHON) -m venv $(LEGACY_DIR)/.venv
	$(LEGACY_DIR)/.venv/bin/python -m pip install -e './$(LEGACY_DIR)[dev]'

lint: model-lint cli-lint
typecheck: model-typecheck cli-typecheck
test: model-test cli-test dashboard-test marketing-test
compile:
	$(PYTHON) -m compileall -q packages/model/src packages/cli/src
build: cli-build marketing-build
verify-package: model-package-check cli-package-check
smoke-init: cli-smoke
check: product-check

$(addprefix legacy-,$(LEGACY_TARGETS)):
	$(MAKE) -C $(LEGACY_DIR) $(patsubst legacy-%,%,$@)

.PHONY: marketing-dev marketing-test marketing-build marketing-check
marketing-dev:
	npm --prefix apps/marketing run dev -- --port 4173 --strictPort
marketing-test:
	npm --prefix apps/marketing test
marketing-build:
	npm --prefix apps/marketing run build
marketing-check: marketing-test marketing-build

.PHONY: dashboard-dev dashboard-test dashboard-browser-test dashboard-build dashboard-check
dashboard-dev:
	npm --prefix apps/dashboard run dev -- --port 4174 --strictPort
dashboard-test:
	npm --prefix apps/dashboard test
	PYTHONPATH=packages/model/src:packages/cli/src packages/model/.venv/bin/python -m pytest apps/dashboard/server/test_export_model.py -q
dashboard-build:
	npm --prefix apps/dashboard run build
dashboard-browser-test:
	npm --prefix apps/dashboard run test:browser
dashboard-check: dashboard-test dashboard-build dashboard-browser-test

# Product model checks use the maintained engine; legacy checks require an explicit prefix.
MODEL_PYTHON := packages/model/.venv/bin/python
MODEL_BIN := packages/model/.venv/bin
.PHONY: model-install model-lint model-typecheck model-test model-build model-smoke model-package-check model-check
model-install:
	$(PYTHON) -m venv packages/model/.venv
	$(MODEL_PYTHON) -m pip install -e './packages/model[dev]'
model-lint:
	$(MODEL_BIN)/ruff check packages/model/src packages/model/tests scripts/verify_model_package.py
	$(MODEL_BIN)/ruff format --check packages/model/src packages/model/tests scripts/verify_model_package.py
model-typecheck:
	$(MODEL_PYTHON) -m mypy --config-file packages/model/pyproject.toml packages/model/src
model-test:
	$(MODEL_PYTHON) -m pytest packages/model/tests examples/forge_workspace/tests examples/model_evolution/tests -q
model-build:
	rm -f packages/model/dist/*.whl packages/model/dist/*.tar.gz
	$(MODEL_PYTHON) -m build packages/model
model-smoke:
	$(MODEL_PYTHON) -m forge_model examples/forge_workspace > /dev/null
	$(MODEL_PYTHON) examples/model_evolution/scenario.py > /dev/null
	$(MODEL_PYTHON) -m forge_model . > /dev/null
model-package-check: model-build
	$(MODEL_PYTHON) scripts/verify_model_package.py
model-check: model-lint model-typecheck model-test model-smoke model-package-check

# Forge workbench CLI; never forwards to the legacy implementation.
CLI_PYTHON := packages/cli/.venv/bin/python
CLI_BIN := packages/cli/.venv/bin
.PHONY: cli-install cli-lint cli-typecheck cli-assets cli-test cli-build cli-package-check cli-check
cli-install:
	$(PYTHON) -m venv packages/cli/.venv
	$(CLI_PYTHON) -m pip install -e './packages/model' -e './packages/cli[dev]'
cli-lint:
	$(CLI_BIN)/ruff check --config packages/cli/pyproject.toml scripts/install_zap.py tests/flow_support.py tests/zap_support.py tests/test_flow_system.py tests/test_flow_performance.py tests/test_flow_zap.py tests/test_zap_install.py scripts/verify_native_release.py tests/test_native_release.py
	$(CLI_BIN)/ruff format --check --config packages/cli/pyproject.toml scripts/install_zap.py tests/flow_support.py tests/zap_support.py tests/test_flow_system.py tests/test_flow_performance.py tests/test_flow_zap.py tests/test_zap_install.py scripts/verify_native_release.py tests/test_native_release.py
	$(CLI_PYTHON) scripts/sync_skill_cli_reference.py --check
	$(CLI_PYTHON) scripts/sync_skill_model_reference.py --check
	$(CLI_BIN)/ruff check packages/cli/src packages/cli/tests packages/cli/setup.py scripts/verify_cli_package.py scripts/verify_customer_install.py scripts/sync_skill_model_reference.py
	$(CLI_BIN)/ruff format --check packages/cli/src packages/cli/tests packages/cli/setup.py scripts/verify_cli_package.py scripts/verify_customer_install.py scripts/sync_skill_model_reference.py
	$(CLI_BIN)/ruff check --config packages/cli/pyproject.toml scripts/prepare_release.py scripts/build_customer_release.py scripts/fetch_pages_release.py
	$(CLI_BIN)/ruff format --check --config packages/cli/pyproject.toml scripts/prepare_release.py scripts/build_customer_release.py scripts/fetch_pages_release.py
cli-typecheck:
	MYPYPATH=packages/model/src $(CLI_PYTHON) -m mypy --config-file packages/cli/pyproject.toml packages/cli/src
cli-assets:
	FORGE_MODEL_PYTHON="$(abspath $(CLI_PYTHON))" npm --prefix apps/dashboard run build
cli-test: cli-assets
	$(CLI_PYTHON) -m pytest packages/cli/tests -q
cli-build: cli-assets
	rm -f packages/model/dist/*.whl packages/model/dist/*.tar.gz packages/cli/dist/*.whl packages/cli/dist/*.tar.gz
	$(CLI_PYTHON) -m build packages/model
	$(CLI_PYTHON) -m build packages/cli
cli-package-check: cli-build
	$(CLI_PYTHON) scripts/verify_cli_package.py
cli-check: cli-lint cli-typecheck cli-test cli-package-check
	$(CLI_PYTHON) -m forge_model . > /dev/null

CLI_COVERAGE = COVERAGE_FILE="$(abspath packages/cli/build/coverage/.coverage)" $(CLI_PYTHON) -m coverage
.PHONY: cli-coverage
cli-coverage: cli-assets
	mkdir -p packages/cli/build/coverage
	$(CLI_COVERAGE) erase --rcfile=packages/cli/coverage.ini
	$(CLI_COVERAGE) run --rcfile=packages/cli/coverage.ini -m pytest packages/cli/tests -q
	$(CLI_COVERAGE) combine --rcfile=packages/cli/coverage.ini
	$(CLI_COVERAGE) report --rcfile=packages/cli/coverage.ini
	$(CLI_COVERAGE) html --rcfile=packages/cli/coverage.ini -d packages/cli/build/coverage/html

.PHONY: cli-smoke
cli-smoke: cli-assets
	$(CLI_PYTHON) -m pytest packages/cli/tests/test_smoke_workflows.py packages/cli/tests/test_malformed_commands.py -q
