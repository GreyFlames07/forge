"""Forge command-line workbench."""

__version__ = "4.0.4"

from .installation import acquire_runtime_lease as _acquire_runtime_lease

_acquire_runtime_lease()
# @forge:code
# id: cli_interface_init
# name: Cli Interface Init
# description: Expose the package entry point and initialize its declared application
#   or public API.
# component: component:cli_interface
# verification:
#   required: []
# @forge:end
