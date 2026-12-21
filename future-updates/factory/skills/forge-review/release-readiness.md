# Release readiness and packaging

Use for a requested release or release review, not as a mandatory gate on every edit. Review evaluates evidence; devops prepares and executes the authorised release.

## Identify the release

Establish intended users, supported platforms/runtime versions, previous supported release, exact revision and immutable artifact identity. Follow the project's versioning policy; describe compatibility impact across CLI commands, APIs, model/config formats, stored data and managed resources. Do not choose a new version scheme or claim support for an untested platform.

## Verify what ships

Build through the documented release path and inspect package contents. Check runtime dependencies, generated resources, bundled schemas/skills and their relative links, executable entry points, and exclusion of credentials, private data and development-only artifacts. Where integrity/signing is part of the release process, verify the produced artifact against that process rather than inventing an attestation.

Install the built artifact in a clean isolated environment outside the source checkout. Exercise the real entrypoint and representative onboarding/runtime operations; an editable-install test does not prove package completeness. Verify supported upgrade paths from prior artifacts with existing configuration, bindings and customer edits. Test uninstall/reinstall data preservation where promised. Report the tested platform/version matrix and unavailable combinations.

For Forge skill releases, confirm canonical references ship for each supported agent, managed edits produce conflicts rather than overwrites, and compatibility redirects resolve. Skill validation is not proof that an agent completed a real delivery journey.

## Evaluate readiness

Tie tests and verification to the release artifact/source; distinguish unit, integration, infrastructure E2E and migration evidence. Assess failed/skipped checks, known limitations, compatibility changes and remaining gates. Confirm applicable UI/accessibility and performance criteria rather than applying arbitrary new targets at release time.

For deployment, establish environment, rollout order, health signals, stop criteria and tested rollback/forward-recovery limits. Use devops' CLI execution contract. Package readiness does not authorise publication or production rollout. State blockers and owner/next action rather than rounding incomplete evidence up to ready.

## Release information

Prepare concise release notes describing user-visible changes, fixes, breaking changes, upgrade steps and material known limitations, with links to supporting evidence where useful. Update installation/compatibility documentation when behaviour changes. Do not claim hosted validation, regulatory compliance or universal compatibility from local tests. Publish or notify only within the user's authorised scope.
