---
id: deployment_tracking_contract
name: Deployment tracking contract
applies_to:
- component:cli_dashboard
- component:dashboard_deployments_view
requirements:
- id: local_deployment_tracking
  name: Track local deployments and observations
  statement: Forge local scripts record deployment outcomes and explicit readiness observations without inventing a deployed revision for existing services.
  acceptance_criteria:
  - id: deployment_tracking_lifecycle
    description: A started target succeeds only after readiness checks; occupied ports are rejected without stopping existing services, and failed or interrupted startup stops owned processes and persists a terminal record.
  - id: deployment_observation_provenance
    description: Observations do not assign a deployed source revision; the exporter rejects malformed, credential-bearing and symlinked evidence and only returns bounded allowlisted records.
  - id: deployment_dashboard_evidence
    description: The dashboard matches runtime evidence to its declared container and environment, presents dated checks separately from successful deployments, and retains displayed data on refresh failure.
---
# Local deployment tracking

Central declarations describe intended local targets. Separate private runtime records
describe attempts and observations. Public infrastructure and continuous monitoring
are not asserted by these records.
