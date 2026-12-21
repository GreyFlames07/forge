"""Private detached-run supervisor entry point."""

import sys
from pathlib import Path

from .execution import execute

if __name__ == "__main__":
    execute(Path(sys.argv[1]), sys.argv[2])

# @forge:code
# id: supervise_detached_run
# name: Supervise Detached Run
# description: Resume a reserved run in a detached Python process using its project root and durable
#   run ID.
# component: component:cli_runner
# @forge:end
