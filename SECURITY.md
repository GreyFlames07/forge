# Security policy

## Reporting a vulnerability

Use **Report a vulnerability** on the repository's
[Security page](https://github.com/GreyFlames07/forge/security) to contact the owner privately.
Include the affected version, reproduction steps and impact. Do not include live
credentials or publish sensitive reproduction details in a public issue.

## Supported distribution

The current native Forge release is available through the
[installation guide](https://greyflames07.github.io/forge/get-started/) and
[GitHub Releases](https://github.com/GreyFlames07/forge/releases/latest).
Pre-4.0 packages are archived and are not the supported installation path.

## Repository protections

Changes to `main` require an up-to-date pull request, successful product CI, one
approval and resolved conversations. Existing CODEOWNERS rules require GreyFlames07
for protected paths, including workflows, acceptance policy, tests, skills and schemas.
These controls apply to administrators. The sole code owner cannot approve their
own protected-file pull requests; no alternate code owner or bypass is configured.

Version tags may be created only by repository administrators. Existing version
tags cannot be rewritten or deleted, including by administrators. Release immutability
applies to releases published after the setting is enabled; older assets are not
retroactively locked. New releases are staged as drafts with all verified native
assets attached before publication.

Actions use a read-only default token, approved GitHub-owned actions pinned to
commit SHAs, and approval for external-fork workflow runs. Publishing native releases
and deploying Pages requires owner approval in their respective environments and
is restricted to `main`. Dependency and secret alerts are enabled; automatic
dependency-update pull requests and scheduled scanning workflows are not enabled,
so this policy does not introduce unrequested Actions spending.
