---
id: architecture_local_only
name: Local-only product
category: constraint
statement: Forge reads a repository on the user's machine and serves its model on loopback
  without a hosted backend, remote project source, account, connector or worker.
acceptance_criteria:
- id: architecture_loopback_only
  description: The native viewer binds 127.0.0.1, serves only its configured repository, rejects
    non-loopback hosts and exposes no remote-source or hosted-authentication controls. Model
    reads require no remote service.
  verification:
    required:
    - type: security.denied
      environment: live
---
