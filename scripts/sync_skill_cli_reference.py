"""Generate the portable skill CLI reference from the canonical command documentation."""

import argparse
from pathlib import Path


def render(repository: Path) -> str:
    """Select the canonical usage sections without repository-only links."""
    source = (repository / "packages/cli/README.md").read_text()
    return (
        "# Forge CLI reference\n\n"
        "Generated from packages/cli/README.md by scripts/sync_skill_cli_reference.py.\n\n"
        + source.split("## Model commands\n", 1)[1]
    )


def main() -> None:
    """Write the generated reference or fail if a release contains stale guidance."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    repository = Path(__file__).resolve().parents[1]
    target = repository / "skills/forge/references/cli.md"
    expected = render(repository)
    if args.check:
        if not target.exists() or target.read_text() != expected:
            raise SystemExit(
                "Skill CLI reference is stale; run scripts/sync_skill_cli_reference.py"
            )
    else:
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(expected)


if __name__ == "__main__":
    main()
# @forge:code
# id: sync_skill_cli_reference
# name: Sync Skill Cli Reference
# description: Generate the portable skill CLI reference from the canonical command
#   documentation.
# component: component:repository_release_tools
# verification:
#   required: []
# @forge:end
