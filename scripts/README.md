# Forge repository tooling

These are contributor tools, not customer installation commands. Customers use the
[live native installer](https://greyflames07.github.io/forge/get-started/).

- `build_customer_release.py`: bundle the managed interpreter, CLI/model, dashboard,
  skills and licence into a native archive and platform manifest.
- `prepare_release.py`: collect internal verification wheels and their checksums;
  this does not publish separate model/CLI packages.
- `fetch_pages_release.py`: validate the current published native release and stage
  the website's download metadata.
- `verify_cli_package.py` / `verify_model_package.py`: isolated internal-wheel checks.
- `verify_customer_install.py`: build and verify the local native product with real browser
  and lifecycle tests, without factory dispatch.
- `run_product_check.py`: native dispatcher behind `.forge/scripts/test/local.sh`;
  reads `.forge/checks.yaml`, lists selected definitions with `--list`, and returns native failures.

See [release operations](../deploy/marketing/README.md). Historical package helpers
remain under `legacy/`; existing customer scripts remain outside Forge's local architecture runtime.
