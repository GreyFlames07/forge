# Deploying Forge itself

- `dashboard/`: customer self-hosting bootstrap/configuration assets for Forge Dashboard.
- `worker/`: portable Docker worker runtime for client-owned deployment authorities and SSH Work access.
- `marketing/`: deployment configuration for Forge's own marketing/accounts/billing services.

These deploy Forge applications. Customer application integration examples belong in `recipes/`; repository build/release tooling belongs in `scripts/`. Secrets remain outside Git. No infrastructure is provisioned by this scaffold.

Local launch and observation adapters are now configured in .forge/operations.yaml.
Use forge deploy --local --input target=dashboard (or target=commercial) to launch
a tracked target, and forge run observe --local --input target=dashboard to record
readiness for an existing service. See ../.forge/knowledge/deployment-tracking.md.
These commands do not provision public infrastructure.
