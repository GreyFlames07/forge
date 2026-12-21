"""Execute the installed Forge CLI."""

from .main import main

raise SystemExit(main())
# @forge:code
# id: cli_interface_main
# name: Cli Interface Main
# description: Expose the package entry point and initialize its declared application
#   or public API.
# component: component:cli_interface
# verification:
#   required: []
# @forge:end
