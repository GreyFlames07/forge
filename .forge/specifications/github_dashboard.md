---
id: github_dashboard
name: GitHub Dashboard Access
applies_to:
- container:dashboard_browser
- container:dashboard_backend
requirements:
- id: verified_github_reader
  name: Verified GitHub Reader
  statement: Read the selected GitHub source branch through the shared model engine.
  acceptance_criteria:
  - id: snapshot_read_integrity
    description: The backend resolves one branch commit and compiles bounded archive files; the viewer checks repository, branch and revision provenance.
  - id: private_viewer_session
    description: OAuth binds signed expiring state, PKCE and the exact opener; user tokens stay in memory and session changes clear cached model data.
---
# GitHub Dashboard

The local exporter remains available. Hosted builds contain no customer snapshot.
The cloud dashboard backend handles GitHub authorization and model reads, and does not
replace the commercial account system used by forge login. Real App registration
and installation require GitHub account-owner approval; fixtures do not prove a
live user authorization flow.
